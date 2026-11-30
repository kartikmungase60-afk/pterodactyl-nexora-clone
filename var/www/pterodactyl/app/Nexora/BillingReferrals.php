<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Pterodactyl\Models\User;
use Throwable;

/**
 * Billing Module -> Referrals (1.68.0).
 *
 *   - Every customer has a code and a link: https://panel/r/<code>. The code starts as their username (or "ref" + id)
 *     and they can change it on Billing -> Referrals.
 *   - Opening the link remembers the code in the visitor's browser (cookie nx_ref, 30 days by default) and opens sign up.
 *   - Signing up (also with Google / Discord / GitHub) links the new account to the code's owner, unless it is the
 *     same person (own account, same IP as the owner's sessions).
 *   - The new customer can get a discount on the first order (percent, set by the admin).
 *   - Every paid invoice of the new customer (orders and renewals, not balance top-ups) gives the referrer a reward:
 *     a percent of the invoice, or a fixed amount on the first order. Rewards wait a few days ("pending", so refunds
 *     can be taken back) and then go onto the referrer's account balance, which pays invoices.
 *   - A refunded / re-opened invoice cancels its reward (or takes it back from the balance).
 *
 * Amounts are cents like everywhere in the Billing Module.
 */
final class BillingReferrals
{
    public const string T_CODES = 'nexora_bm_ref_codes';
    public const string T_LINKS = 'nexora_bm_referrals';
    public const string T_REWARDS = 'nexora_bm_ref_rewards';
    public const string COOKIE = 'nx_ref';

    public static function ensureTables(): bool
    {
        static $ok = null;
        if ($ok !== null) {
            return $ok;
        }
        try {
            if (! Schema::hasTable(self::T_CODES)) {
                Schema::create(self::T_CODES, function ($table): void {
                    $table->increments('id');
                    $table->unsignedInteger('user_id')->unique();
                    $table->string('code', 32)->unique();
                    $table->unsignedInteger('clicks')->default(0);
                    $table->timestamps();
                });
            }
            if (! Schema::hasTable(self::T_LINKS)) {
                Schema::create(self::T_LINKS, function ($table): void {
                    $table->increments('id');
                    $table->unsignedInteger('user_id')->unique();
                    $table->unsignedInteger('referrer_id')->index();
                    $table->string('code', 32);
                    $table->string('ip_hash', 64)->nullable();
                    $table->timestamp('created_at')->nullable();
                });
            }
            if (! Schema::hasTable(self::T_REWARDS)) {
                Schema::create(self::T_REWARDS, function ($table): void {
                    $table->increments('id');
                    $table->unsignedInteger('referrer_id')->index();
                    $table->unsignedInteger('user_id')->index();
                    $table->unsignedInteger('invoice_id')->unique();
                    $table->bigInteger('amount');
                    $table->string('status', 12)->default('pending')->index();
                    $table->timestamp('available_at')->nullable();
                    $table->timestamps();
                });
            }

            return $ok = true;
        } catch (Throwable $e) {
            Log::warning('Nexora billing: could not create the referral tables, run "php artisan migrate --force"', ['error' => $e->getMessage()]);

            return $ok = false;
        }
    }

    /* ------------------------------------------------------------------ settings */

    private static ?NexoraSettings $settings = null;

    /** The settings, loaded once per request (rules() and enabled() run on every quote and payment). */
    private static function s(string $key, string $default = ''): string
    {
        self::$settings ??= app(NexoraSettings::class);

        return self::$settings->get($key, $default);
    }

    public static function enabled(): bool
    {
        try {
            return self::s('bm_ref_enabled', '0') === '1' && self::s('bm_enabled', '0') === '1' && BillingModule::ready() && self::ensureTables() && BillingWallet::ensureTables();
        } catch (Throwable) {
            return false;
        }
    }

    /** @return array{type: string, percent: int, fixed: int, months: int, hold: int, discount: int, cookie: int, landing: string} */
    public static function rules(): array
    {
        $type = self::s('bm_ref_type', 'percent') === 'fixed' ? 'fixed' : 'percent';

        return [
            'type' => $type,
            'percent' => max(1, min(50, (int) self::s('bm_ref_percent', '10'))),
            'fixed' => max(0, min(100000, (int) round(((float) self::s('bm_ref_fixed', '2')) * 100))),
            'months' => max(0, min(60, (int) self::s('bm_ref_months', '0'))),
            'hold' => max(0, min(60, (int) self::s('bm_ref_hold', '7'))),
            'discount' => max(0, min(90, (int) self::s('bm_ref_discount', '10'))),
            'cookie' => max(1, min(365, (int) self::s('bm_ref_cookie', '30'))),
            'landing' => self::s('bm_ref_landing', 'register') === 'home' ? 'home' : 'register',
        ];
    }

    /* ------------------------------------------------------------------ codes */

    public static function validCode(string $code): bool
    {
        return (bool) preg_match('/^[a-z0-9][a-z0-9_-]{2,23}$/', $code);
    }

    /** The user's code (made on first use from the username, else "ref" + id). */
    public static function code(int $userId): string
    {
        $row = DB::table(self::T_CODES)->where('user_id', $userId)->first();
        if ($row !== null) {
            return (string) $row->code;
        }
        $username = (string) DB::table('users')->where('id', $userId)->value('username');
        $base = strtolower((string) preg_replace('/[^a-z0-9_-]+/i', '', $username));
        $candidates = [];
        if (self::validCode($base)) {
            $candidates[] = $base;
        }
        $candidates[] = 'ref' . $userId;
        $candidates[] = 'ref' . $userId . '-' . strtolower(Str::random(4));
        foreach ($candidates as $code) {
            try {
                DB::table(self::T_CODES)->insertOrIgnore(['user_id' => $userId, 'code' => $code, 'clicks' => 0, 'created_at' => now(), 'updated_at' => now()]);
            } catch (Throwable) {
                continue;
            }
            $row = DB::table(self::T_CODES)->where('user_id', $userId)->first();
            if ($row !== null) {
                return (string) $row->code;
            }
        }

        throw new BillingException('Your referral code could not be created. Please try again.');
    }

    /** Changes the user's code. Returns an error text or null. */
    public static function setCode(int $userId, string $code): ?string
    {
        $code = strtolower(trim($code));
        if (! self::validCode($code)) {
            return 'Use 3 to 24 characters: letters, numbers, - and _ (starting with a letter or number).';
        }
        if (in_array($code, ['admin', 'administrator', 'support', 'staff', 'billing', 'panel', 'root', 'system', 'nexora'], true)) {
            return 'This code is reserved. Pick another one.';
        }
        self::code($userId);
        if (DB::table(self::T_CODES)->where('code', $code)->where('user_id', '!=', $userId)->exists()) {
            return 'This code is already taken.';
        }
        DB::table(self::T_CODES)->where('user_id', $userId)->update(['code' => $code, 'updated_at' => now()]);

        return null;
    }

    public static function link(string $code): string
    {
        return rtrim((string) config('app.url'), '/') . '/r/' . $code;
    }

    /** /r/<code> was opened: count the click (once per visitor and day). Returns the code when it exists. */
    public static function click(Request $request, string $code): ?string
    {
        $code = strtolower($code);
        if (! self::validCode($code)) {
            return null;
        }
        $row = DB::table(self::T_CODES)->where('code', $code)->first(['id', 'user_id']);
        if ($row === null) {
            return null;
        }
        try {
            if (Cache::add('nexora:ref:click:' . $row->id . ':' . sha1((string) $request->ip()) . ':' . date('Ymd'), 1, 90000)) {
                DB::table(self::T_CODES)->where('id', $row->id)->increment('clicks');
            }
        } catch (Throwable) {
            // counting is only nice to have
        }

        return $code;
    }

    /* ------------------------------------------------------------------ sign up */

    /**
     * A new account: link it to the code in the visitor's browser. Same person (own code, same IP as one of the
     * referrer's sessions or recent activity) is not linked.
     */
    public static function attach(User $user, Request $request): void
    {
        try {
            if (! self::enabled()) {
                return;
            }
            $code = strtolower((string) $request->cookie(self::COOKIE, ''));
            if (! self::validCode($code)) {
                return;
            }
            $owner = DB::table(self::T_CODES)->where('code', $code)->value('user_id');
            if ($owner === null || (int) $owner === (int) $user->id) {
                return;
            }
            $ip = (string) $request->ip();
            if (self::sameNetwork((int) $owner, $ip)) {
                Log::info('Nexora billing: referral of user ' . $user->id . ' not linked (same IP as the referrer)');

                return;
            }
            DB::table(self::T_LINKS)->insertOrIgnore([
                'user_id' => (int) $user->id,
                'referrer_id' => (int) $owner,
                'code' => $code,
                'ip_hash' => sha1($ip),
                'created_at' => now(),
            ]);
            Notifications::push((int) $owner, 'referral', 'New referral', 'Somebody signed up with your referral link.', '/?billing=referrals', 'user-plus', 'success');
        } catch (Throwable $e) {
            Log::warning('Nexora billing: referral could not be saved', ['error' => $e->getMessage()]);
        }
    }

    private static function sameNetwork(int $referrerId, string $ip): bool
    {
        if (self::s('bm_ref_same_ip', '1') !== '1' || $ip === '') {
            return false;
        }
        try {
            if (Schema::hasTable('nexora_user_sessions') && DB::table('nexora_user_sessions')->where('user_id', $referrerId)->where('ip', $ip)->exists()) {
                return true;
            }
        } catch (Throwable) {
            // table of another version
        }
        try {
            if (Schema::hasTable('activity_logs') && DB::table('activity_logs')->where('actor_type', (new User())->getMorphClass())->where('actor_id', $referrerId)->where('ip', $ip)
                ->where('timestamp', '>=', now()->subDays(60))->exists()) {
                return true;
            }
        } catch (Throwable) {
            // columns of another panel version
        }
        // Other accounts that signed up from this address with the same referrer: one per address.
        return DB::table(self::T_LINKS)->where('referrer_id', $referrerId)->where('ip_hash', sha1($ip))->exists();
    }

    public static function referrerOf(int $userId): ?int
    {
        if (! self::enabled()) {
            return null;
        }
        $id = DB::table(self::T_LINKS)->where('user_id', $userId)->value('referrer_id');

        return $id !== null ? (int) $id : null;
    }

    /* ------------------------------------------------------------------ discount for the new customer */

    /** Percent off the first order of a referred customer (0: none). */
    public static function discountFor(?int $userId): int
    {
        if ($userId === null) {
            return 0;
        }
        try {
            $rules = self::rules();
            if ($rules['discount'] <= 0 || self::referrerOf($userId) === null) {
                return 0;
            }
            $ordered = DB::table(BillingModule::T_INVOICES)->where('user_id', $userId)->where('type', 'new')->whereIn('status', ['paid', 'unpaid'])->exists();

            return $ordered ? 0 : $rules['discount'];
        } catch (Throwable) {
            return 0;
        }
    }

    /* ------------------------------------------------------------------ rewards */

    /** A paid invoice (called by BillingModule::markPaid). */
    public static function onPaid(object $invoice): void
    {
        try {
            if ($invoice->type === 'topup' || (int) $invoice->total <= 0 || ! self::enabled()) {
                return;
            }
            $link = DB::table(self::T_LINKS)->where('user_id', $invoice->user_id)->first();
            if ($link === null || (int) $link->referrer_id === (int) $invoice->user_id) {
                return;
            }
            $rules = self::rules();
            if ($rules['months'] > 0 && $link->created_at !== null && CarbonImmutable::parse((string) $link->created_at)->addMonths($rules['months'])->isPast()) {
                return;
            }
            if ($rules['type'] === 'fixed') {
                // Once per referred customer: on the first paid order.
                if ($invoice->type !== 'new' || DB::table(self::T_REWARDS)->where('user_id', $invoice->user_id)->whereIn('status', ['pending', 'available'])->exists()) {
                    return;
                }
                $amount = min($rules['fixed'], (int) $invoice->total);
            } else {
                $amount = (int) floor((int) $invoice->total * $rules['percent'] / 100);
            }
            if ($amount <= 0) {
                return;
            }
            $now = now();
            $inserted = DB::table(self::T_REWARDS)->insertOrIgnore([
                'referrer_id' => (int) $link->referrer_id,
                'user_id' => (int) $invoice->user_id,
                'invoice_id' => (int) $invoice->id,
                'amount' => $amount,
                'status' => 'pending',
                'available_at' => $now->copy()->addDays($rules['hold']),
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            if ($inserted > 0 && $rules['hold'] === 0) {
                self::release();
            }
        } catch (Throwable $e) {
            Log::warning('Nexora billing: referral reward failed', ['invoice' => $invoice->id ?? null, 'error' => $e->getMessage()]);
        }
    }

    /** Pending rewards whose waiting time is over go onto the balance (from the billing scheduler and the Referrals page). */
    public static function release(int $limit = 200): int
    {
        if (! self::enabled()) {
            return 0;
        }
        $done = 0;
        foreach (DB::table(self::T_REWARDS)->where('status', 'pending')->where('available_at', '<=', now())->orderBy('id')->limit($limit)->get() as $r) {
            // The invoice must still be paid.
            $status = DB::table(BillingModule::T_INVOICES)->where('id', $r->invoice_id)->value('status');
            if ($status !== 'paid') {
                DB::table(self::T_REWARDS)->where('id', $r->id)->where('status', 'pending')->update(['status' => 'cancelled', 'updated_at' => now()]);
                continue;
            }
            // Only the request that flips the row pays it out (no double credit).
            if (DB::table(self::T_REWARDS)->where('id', $r->id)->where('status', 'pending')->update(['status' => 'available', 'updated_at' => now()]) === 1) {
                BillingWallet::change((int) $r->referrer_id, (int) $r->amount, 'referral', (int) $r->invoice_id, 'Referral reward ' . BillingModule::invoiceNumber((int) $r->invoice_id));
                $done++;
            }
        }

        return $done;
    }

    /** The invoice was refunded, cancelled or re-opened: its reward is cancelled (or taken back from the balance). */
    public static function reverse(object $invoice): void
    {
        try {
            if (! self::ensureTables()) {
                return;
            }
            $r = DB::table(self::T_REWARDS)->where('invoice_id', $invoice->id)->first();
            if ($r === null || $r->status === 'cancelled') {
                return;
            }
            if (DB::table(self::T_REWARDS)->where('id', $r->id)->where('status', $r->status)->update(['status' => 'cancelled', 'updated_at' => now()]) === 1 && $r->status === 'available') {
                BillingWallet::change((int) $r->referrer_id, -(int) $r->amount, 'ref-revert', (int) $invoice->id, 'Referral reward taken back ' . BillingModule::invoiceNumber((int) $invoice->id));
            }
        } catch (Throwable $e) {
            Log::warning('Nexora billing: referral reward could not be reversed', ['error' => $e->getMessage()]);
        }
    }

    /* ------------------------------------------------------------------ pages */

    private static function mask(string $name): string
    {
        $name = trim($name);
        $len = mb_strlen($name);
        if ($len <= 2) {
            return mb_substr($name, 0, 1) . '*';
        }

        return mb_substr($name, 0, 2) . str_repeat('*', min(6, max(2, $len - 3))) . mb_substr($name, -1);
    }

    /** Everything Billing -> Referrals shows to the user. */
    public static function overview(int $userId): array
    {
        self::release(50);
        $code = self::code($userId);
        $row = DB::table(self::T_CODES)->where('user_id', $userId)->first();
        $rules = self::rules();
        $links = DB::table(self::T_LINKS . ' as l')->leftJoin('users as u', 'u.id', '=', 'l.user_id')
            ->where('l.referrer_id', $userId)->orderByDesc('l.id')->limit(200)
            ->get(['l.user_id', 'l.created_at', 'u.username']);
        $rewards = DB::table(self::T_REWARDS)->where('referrer_id', $userId)->orderByDesc('id')->limit(200)->get();
        $byUser = [];
        foreach ($rewards as $r) {
            if ($r->status !== 'cancelled') {
                $byUser[(int) $r->user_id] = ($byUser[(int) $r->user_id] ?? 0) + (int) $r->amount;
            }
        }
        $sum = fn (string $status): int => (int) DB::table(self::T_REWARDS)->where('referrer_id', $userId)->where('status', $status)->sum('amount');

        return [
            'code' => $code,
            'link' => self::link($code),
            'clicks' => (int) ($row->clicks ?? 0),
            'signups' => (int) DB::table(self::T_LINKS)->where('referrer_id', $userId)->count(),
            'customers' => (int) DB::table(self::T_REWARDS)->where('referrer_id', $userId)->where('status', '!=', 'cancelled')->distinct()->count('user_id'),
            'earned' => $sum('available'),
            'pending' => $sum('pending'),
            'balance' => BillingWallet::balance($userId),
            'rules' => $rules,
            'referrals' => $links->map(fn ($l): array => [
                'name' => self::mask((string) ($l->username ?? 'user')),
                'joined' => $l->created_at ? CarbonImmutable::parse((string) $l->created_at)->toIso8601String() : null,
                'earned' => $byUser[(int) $l->user_id] ?? 0,
                'customer' => isset($byUser[(int) $l->user_id]),
            ])->all(),
            'rewards' => $rewards->take(50)->map(fn ($r): array => [
                'id' => (int) $r->id,
                'amount' => (int) $r->amount,
                'status' => (string) $r->status,
                'invoice' => BillingModule::invoiceNumber((int) $r->invoice_id),
                'created_at' => $r->created_at ? CarbonImmutable::parse((string) $r->created_at)->toIso8601String() : null,
                'available_at' => $r->available_at ? CarbonImmutable::parse((string) $r->available_at)->toIso8601String() : null,
            ])->values()->all(),
        ];
    }

    /** Admin -> Billing Module -> Referrals. */
    public static function adminOverview(): array
    {
        self::release(200);
        $top = DB::table(self::T_LINKS . ' as l')
            ->leftJoin('users as u', 'u.id', '=', 'l.referrer_id')
            ->select('l.referrer_id', 'u.username', 'u.email', DB::raw('count(*) as signups'))
            ->groupBy('l.referrer_id', 'u.username', 'u.email')->orderByDesc('signups')->limit(50)->get();
        $earned = DB::table(self::T_REWARDS)->where('status', '!=', 'cancelled')->select('referrer_id', DB::raw('sum(amount) as total'))->groupBy('referrer_id')->pluck('total', 'referrer_id');
        $codes = DB::table(self::T_CODES)->pluck('code', 'user_id');
        $rewards = DB::table(self::T_REWARDS . ' as r')
            ->leftJoin('users as a', 'a.id', '=', 'r.referrer_id')->leftJoin('users as b', 'b.id', '=', 'r.user_id')
            ->orderByDesc('r.id')->limit(100)->get(['r.*', 'a.username as referrer', 'b.username as customer']);

        return [
            'totals' => [
                'signups' => (int) DB::table(self::T_LINKS)->count(),
                'paid' => (int) DB::table(self::T_REWARDS)->where('status', 'available')->sum('amount'),
                'pending' => (int) DB::table(self::T_REWARDS)->where('status', 'pending')->sum('amount'),
                'clicks' => (int) DB::table(self::T_CODES)->sum('clicks'),
            ],
            'top' => $top->map(fn ($t): array => [
                'id' => (int) $t->referrer_id,
                'username' => (string) ($t->username ?? '#' . $t->referrer_id),
                'email' => (string) ($t->email ?? ''),
                'code' => (string) ($codes[$t->referrer_id] ?? ''),
                'signups' => (int) $t->signups,
                'earned' => (int) ($earned[$t->referrer_id] ?? 0),
            ])->all(),
            'rewards' => $rewards->map(fn ($r): array => [
                'id' => (int) $r->id,
                'referrer' => (string) ($r->referrer ?? '#' . $r->referrer_id),
                'customer' => (string) ($r->customer ?? '#' . $r->user_id),
                'invoice' => BillingModule::invoiceNumber((int) $r->invoice_id),
                'amount' => (int) $r->amount,
                'status' => (string) $r->status,
                'created_at' => $r->created_at ? CarbonImmutable::parse((string) $r->created_at)->toIso8601String() : null,
                'available_at' => $r->available_at ? CarbonImmutable::parse((string) $r->available_at)->toIso8601String() : null,
            ])->all(),
        ];
    }

    /** Admin cancels a reward (taken back from the balance when it was already paid out). */
    public static function cancelReward(int $id): bool
    {
        $r = DB::table(self::T_REWARDS)->find($id);
        if ($r === null || $r->status === 'cancelled') {
            return false;
        }
        if (DB::table(self::T_REWARDS)->where('id', $id)->where('status', $r->status)->update(['status' => 'cancelled', 'updated_at' => now()]) !== 1) {
            return false;
        }
        if ($r->status === 'available') {
            BillingWallet::change((int) $r->referrer_id, -(int) $r->amount, 'ref-revert', (int) $r->invoice_id, 'Referral reward cancelled by an administrator');
        }

        return true;
    }
}
