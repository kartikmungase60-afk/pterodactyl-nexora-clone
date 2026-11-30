<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:806e699e19
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: Billing Module
 *   plans     own logo (shown next to the plan name, next to the cover image)
 *   invoices  is_test: the payment was made in a gateway's test mode (Stripe test keys, Paddle / PayPal sandbox)
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('nexora_bm_plans') && ! Schema::hasColumn('nexora_bm_plans', 'logo')) {
            Schema::table('nexora_bm_plans', function (Blueprint $table): void {
                $table->string('logo', 500)->default('');
            });
        }

        if (Schema::hasTable('nexora_bm_invoices') && ! Schema::hasColumn('nexora_bm_invoices', 'is_test')) {
            Schema::table('nexora_bm_invoices', function (Blueprint $table): void {
                $table->boolean('is_test')->default(false);
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('nexora_bm_plans') && Schema::hasColumn('nexora_bm_plans', 'logo')) {
            Schema::table('nexora_bm_plans', function (Blueprint $table): void {
                $table->dropColumn('logo');
            });
        }

        if (Schema::hasTable('nexora_bm_invoices') && Schema::hasColumn('nexora_bm_invoices', 'is_test')) {
            Schema::table('nexora_bm_invoices', function (Blueprint $table): void {
                $table->dropColumn('is_test');
            });
        }
    }
};
