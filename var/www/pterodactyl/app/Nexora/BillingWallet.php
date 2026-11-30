<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:2a51ea38fe
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * Billing Module → customer area: every user's Customer PIN (NX-123456) and account balance.
 *
 * The balance is topped up with the payment methods of the Billing Module: a top-up is an invoice of
 * the type "topup" and the money is added to the balance the moment that invoice is paid
 * (BillingModule::markPaid). Amounts are cents, like everywhere in the Billing Module.
 */
final class BillingWallet
{
    public const string T_CUSTOMERS = 'nexora_bm_customers';
    public const string T_CREDITS = 'nexora_bm_credits';

    /** Top-up limits in the currency's main unit (e.g. 1 to 1000 EUR). */
    public const int DEFAULT_MIN = 1;
    public const int DEFAULT_MAX = 1000;

    /**
     * Creates the two tables when the migration has not run yet, so the customer area works right
     * after copying the files. Safe to call on every request.
     */
    public static function ensureTables(): bool
    {
        static $ok = null;
        if ($ok !== null) {
            return $ok;
        }
        try {
            if (! Schema::hasTable(self::T_CUSTOMERS)) {
                Schema::create(self::T_CUSTOMERS, function ($table): void {
                    $table->increments('id');
                    $table->unsignedInteger('user_id')->unique();
                    $table->string('pin', 16)->unique();
                    $table->bigInteger('balance')->default(0);
                    $table->timestamps();
                });
            }
            if (! Schema::hasTable(self::T_CREDITS)) {
                Schema::create(self::T_CREDITS, function ($table): void {
                    $table->increments('id');
                    $table->unsignedInteger('user_id')->index();
                    $table->bigInteger('amount');
                    $table->bigInteger('balance_after');
                    $table->string('type', 20)->default('topup');
                    $table->unsignedInteger('invoice_id')->nullable()->index();
                    $table->string('note', 255)->nullable();
                    $table->timestamp('created_at')->nullable();
                });
            }

            return $ok = true;
        } catch (Throwable $e) {
            Log::warning('Nexora billing: could not create the customer tables, run "php artisan migrate --force"', ['error' => $e->getMessage()]);

            return $ok = false;
        }
    }

    /** A free PIN like NX-424244. */
    private static function newPin(): string
    {
        for ($i = 0; $i < 50; $i++) {
            $pin = 'NX-' . random_int(100000, 999999);
            if (! DB::table(self::T_CUSTOMERS)->where('pin', $pin)->exists()) {
                return $pin;
            }
        }

        // 900 000 PINs are almost used up: fall back to eight digits.
        return 'NX-' . random_int(10000000, 99999999);
    }

    /**
     * The customer row of a user (PIN and balance). It is created on first use, so every account has
     * a PIN, also the ones that registered after the update.
     */
    public static function customer(int $userId): object
    {
        $row = DB::table(self::T_CUSTOMERS)->where('user_id', $userId)->first();
        if ($row !== null) {
            return $row;
        }
        for ($try = 0; $try < 5; $try++) {
            try {
                DB::table(self::T_CUSTOMERS)->insertOrIgnore([
                    'user_id' => $userId,
                    'pin' => self::newPin(),
                    'balance' => 0,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            } catch (Throwable) {
                // A PIN collided in the meantime: try another one.
            }
            $row = DB::table(self::T_CUSTOMERS)->where('user_id', $userId)->first();
            if ($row !== null) {
                return $row;
            }
        }

        throw new BillingException('Your customer account could not be created. Please try again.');
    }

    public static function balance(int $userId): int
    {
        return (int) self::customer($userId)->balance;
    }

    /**
     * Adds (or, with a negative amount, takes) money. Never lets the balance go below zero.
     *
     * @return int the new balance
     */
    public static function change(int $userId, int $cents, string $type, ?int $invoiceId = null, ?string $note = null): int
    {
        self::customer($userId);

        return (int) DB::transaction(function () use ($userId, $cents, $type, $invoiceId, $note): int {
            $row = DB::table(self::T_CUSTOMERS)->where('user_id', $userId)->lockForUpdate()->first();
            $after = max(0, (int) $row->balance + $cents);
            DB::table(self::T_CUSTOMERS)->where('user_id', $userId)->update(['balance' => $after, 'updated_at' => now()]);
            DB::table(self::T_CREDITS)->insert([
                'user_id' => $userId,
                'amount' => $after - (int) $row->balance,
                'balance_after' => $after,
                'type' => mb_substr($type, 0, 20),
                'invoice_id' => $invoiceId,
                'note' => $note !== null ? mb_substr($note, 0, 255) : null,
                'created_at' => now(),
            ]);

            return $after;
        });
    }

    /** Is the money of this top-up invoice on the balance right now? (credited more often than reverted) */
    private static function credited(object $invoice): bool
    {
        $rows = DB::table(self::T_CREDITS)->where('invoice_id', $invoice->id)->whereIn('type', ['topup', 'revert'])->pluck('type');

        return $rows->filter(fn ($t): bool => $t === 'topup')->count() > $rows->filter(fn ($t): bool => $t === 'revert')->count();
    }

    /**
     * 1.68.0: pays an open invoice of the user from the account balance (top-ups and referral rewards).
     * The money is taken in one locked transaction, then the invoice is marked paid like any other payment;
     * when another payment came first the money goes straight back.
     */
    public static function payInvoice(BillingModule $bm, object $invoice, int $userId): void
    {
        if ((int) $invoice->user_id !== $userId || $invoice->status !== 'unpaid') {
            throw new BillingException('This invoice is not open anymore.');
        }
        if ($invoice->type === 'topup') {
            throw new BillingException('A balance top-up can not be paid with the balance.');
        }
        $total = (int) $invoice->total;
        if ($total <= 0) {
            throw new BillingException('This invoice has nothing to pay.');
        }
        self::customer($userId);
        DB::transaction(function () use ($userId, $total, $invoice): void {
            $row = DB::table(self::T_CUSTOMERS)->where('user_id', $userId)->lockForUpdate()->first();
            if ((int) $row->balance < $total) {
                throw new BillingException('Your balance is too low for this invoice.');
            }
            $after = (int) $row->balance - $total;
            DB::table(self::T_CUSTOMERS)->where('user_id', $userId)->update(['balance' => $after, 'updated_at' => now()]);
            DB::table(self::T_CREDITS)->insert([
                'user_id' => $userId, 'amount' => -$total, 'balance_after' => $after, 'type' => 'payment',
                'invoice_id' => (int) $invoice->id, 'note' => 'Paid ' . BillingModule::invoiceNumber((int) $invoice->id), 'created_at' => now(),
            ]);
        });
        if (! $bm->markPaid((int) $invoice->id, 'balance', 'balance-' . $invoice->id)) {
            self::change($userId, $total, 'refund', (int) $invoice->id, 'Returned: ' . BillingModule::invoiceNumber((int) $invoice->id) . ' was already paid');
            throw new BillingException('This invoice is not open anymore.');
        }
    }

    /** An invoice paid from the balance is refunded, cancelled or re-opened: the money goes back onto the balance (once). */
    public static function revertBalancePayment(object $invoice): void
    {
        if (($invoice->gateway ?? '') !== 'balance') {
            return;
        }
        $rows = DB::table(self::T_CREDITS)->where('invoice_id', $invoice->id)->whereIn('type', ['payment', 'refund'])->get(['type', 'amount']);
        $paid = (int) -$rows->where('type', 'payment')->sum('amount');
        $back = (int) $rows->where('type', 'refund')->sum('amount');
        if ($paid - $back > 0) {
            self::change((int) $invoice->user_id, $paid - $back, 'refund', (int) $invoice->id, 'Refund ' . BillingModule::invoiceNumber((int) $invoice->id));
        }
    }

    /** Can the balance pay invoices? (Billing Module -> Account Balance) */
    public static function payEnabled(BillingModule $bm): bool
    {
        return $bm->settings()->get('bm_balance_pay', '1') !== '0';
    }

    /** A paid top-up invoice: the money goes onto the balance (once per payment). */
    public static function applyTopup(object $invoice): void
    {
        if (self::credited($invoice)) {
            return;
        }
        self::change((int) $invoice->user_id, (int) $invoice->total, 'topup', (int) $invoice->id, 'Top-up ' . BillingModule::invoiceNumber((int) $invoice->id));
    }

    /** A paid top-up that is refunded, cancelled or re-opened by an administrator: the money leaves the balance again. */
    public static function revertTopup(object $invoice): void
    {
        if (! self::credited($invoice)) {
            return;
        }
        self::change((int) $invoice->user_id, -(int) $invoice->total, 'revert', (int) $invoice->id, 'Reversed ' . BillingModule::invoiceNumber((int) $invoice->id));
    }

    /** @return array{min: int, max: int, presets: int[]} in cents */
    public static function limits(BillingModule $bm): array
    {
        $s = $bm->settings();
        $min = max(1, (int) $s->get('bm_topup_min', (string) self::DEFAULT_MIN));
        $max = max($min, min(100000, (int) $s->get('bm_topup_max', (string) self::DEFAULT_MAX)));
        // Presets between the limits, e.g. 5 / 10 / 25 / 50 / 100.
        $presets = array_values(array_filter([5, 10, 25, 50, 100], fn (int $p): bool => $p >= $min && $p <= $max));

        return ['min' => $min * 100, 'max' => $max * 100, 'presets' => array_map(fn (int $p): int => $p * 100, $presets)];
    }

    /** Is "add balance" switched on (Admin → Billing Module → Settings)? */
    public static function topupEnabled(BillingModule $bm): bool
    {
        return $bm->settings()->get('bm_topup', '1') !== '0';
    }

    /**
     * Creates the unpaid top-up invoice. It is paid like every other invoice (card, PayPal, ...).
     *
     * @return object the invoice row
     */
    public static function createTopup(BillingModule $bm, int $userId, int $cents): object
    {
        if (! self::topupEnabled($bm)) {
            throw new BillingException('Adding balance is turned off.');
        }
        $lim = self::limits($bm);
        if ($cents < $lim['min'] || $cents > $lim['max']) {
            throw new BillingException('Enter an amount between ' . $bm->money($lim['min']) . ' and ' . $bm->money($lim['max']) . '.');
        }
        if ($bm->gateways()->available() === [] && ! $bm->gateways()->demoEnabled()) {
            throw new BillingException('No payment method is set up yet. Please contact an administrator.');
        }
        // A few open top-ups at a time are enough.
        if (DB::table(BillingModule::T_INVOICES)->where('user_id', $userId)->where('type', 'topup')->where('status', 'unpaid')->count() >= 5) {
            throw new BillingException('You have 5 unpaid balance top-ups. Pay or cancel them on Invoices first.');
        }

        $now = now();
        $id = (int) DB::table(BillingModule::T_INVOICES)->insertGetId([
            'user_id' => $userId,
            'service_id' => null,
            'type' => 'topup',
            'status' => 'unpaid',
            'description' => 'Account balance top-up',
            'subtotal' => $cents,
            'discount' => 0,
            'total' => $cents,
            'currency' => $bm->currency(),
            'cycle' => null,
            'due_at' => $now,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return DB::table(BillingModule::T_INVOICES)->find($id);
    }
}
