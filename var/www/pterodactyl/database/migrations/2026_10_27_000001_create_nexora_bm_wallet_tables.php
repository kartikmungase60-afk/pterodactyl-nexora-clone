<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:48423882f0
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: Billing Module → customer area.
 *   nexora_bm_customers   one row per user: the Customer PIN (NX-123456) and the account balance (cents)
 *   nexora_bm_credits     every balance change (top-up, admin change), for the audit trail
 * Every existing user gets a PIN here; new users get theirs the first time they open Billing.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_bm_customers')) {
            Schema::create('nexora_bm_customers', function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('user_id')->unique();
                $table->string('pin', 16)->unique();
                $table->bigInteger('balance')->default(0);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_bm_credits')) {
            Schema::create('nexora_bm_credits', function (Blueprint $table): void {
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

        // PINs for the users that already exist.
        if (Schema::hasTable('users')) {
            $taken = DB::table('nexora_bm_customers')->pluck('pin')->flip()->all();
            DB::table('users')->select('id')->whereNotIn('id', DB::table('nexora_bm_customers')->select('user_id'))->orderBy('id')->chunk(500, function ($users) use (&$taken): void {
                $rows = [];
                foreach ($users as $u) {
                    do {
                        $pin = 'NX-' . random_int(100000, 999999);
                    } while (isset($taken[$pin]));
                    $taken[$pin] = true;
                    $rows[] = ['user_id' => (int) $u->id, 'pin' => $pin, 'balance' => 0, 'created_at' => now(), 'updated_at' => now()];
                }
                DB::table('nexora_bm_customers')->insertOrIgnore($rows);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_bm_credits');
        Schema::dropIfExists('nexora_bm_customers');
    }
};
