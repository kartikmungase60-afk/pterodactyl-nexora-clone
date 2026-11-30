<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:6019d80cf3
 */

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Billing Module extras: the add-ons of a plan (server software, CPU boost, extra memory / storage /
 * backups / databases) and what a customer chose for a service.
 */
return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('nexora_bm_plans') && ! Schema::hasColumn('nexora_bm_plans', 'addons')) {
            Schema::table('nexora_bm_plans', function (Blueprint $table): void {
                $table->text('addons')->nullable();
            });
        }
        if (Schema::hasTable('nexora_bm_services') && ! Schema::hasColumn('nexora_bm_services', 'options')) {
            Schema::table('nexora_bm_services', function (Blueprint $table): void {
                $table->text('options')->nullable();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('nexora_bm_plans', 'addons')) {
            Schema::table('nexora_bm_plans', function (Blueprint $table): void {
                $table->dropColumn('addons');
            });
        }
        if (Schema::hasColumn('nexora_bm_services', 'options')) {
            Schema::table('nexora_bm_services', function (Blueprint $table): void {
                $table->dropColumn('options');
            });
        }
    }
};
