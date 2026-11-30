<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:cabdf91350
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora 1.68.0: Billing Module -> Referrals.
 *   nexora_bm_ref_codes    one code per customer (https://panel/r/<code>) and how often the link was opened
 *   nexora_bm_referrals    who signed up with whose link (one referrer per account)
 *   nexora_bm_ref_rewards  one reward per paid invoice of a referred customer (pending -> available / cancelled)
 * The tables are also created on first use (BillingReferrals::ensureTables) when this migration has not run.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_bm_ref_codes')) {
            Schema::create('nexora_bm_ref_codes', function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('user_id')->unique();
                $table->string('code', 32)->unique();
                $table->unsignedInteger('clicks')->default(0);
                $table->timestamps();
            });
        }
        if (! Schema::hasTable('nexora_bm_referrals')) {
            Schema::create('nexora_bm_referrals', function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('user_id')->unique();
                $table->unsignedInteger('referrer_id')->index();
                $table->string('code', 32);
                $table->string('ip_hash', 64)->nullable();
                $table->timestamp('created_at')->nullable();
            });
        }
        if (! Schema::hasTable('nexora_bm_ref_rewards')) {
            Schema::create('nexora_bm_ref_rewards', function (Blueprint $table): void {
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
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_bm_ref_rewards');
        Schema::dropIfExists('nexora_bm_referrals');
        Schema::dropIfExists('nexora_bm_ref_codes');
    }
};
