<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:20975dab65
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: Billing Module design options (Admin → Billing Module → Categories / Plans).
 *   categories   accent colour and a short tagline
 *   plans        accent colour, subtitle, button text and a "highlight" flag for the recommended plan
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('nexora_bm_categories')) {
            Schema::table('nexora_bm_categories', function (Blueprint $table): void {
                if (! Schema::hasColumn('nexora_bm_categories', 'accent')) {
                    $table->string('accent', 9)->default('');
                }
                if (! Schema::hasColumn('nexora_bm_categories', 'tagline')) {
                    $table->string('tagline', 120)->default('');
                }
            });
        }

        if (Schema::hasTable('nexora_bm_plans')) {
            Schema::table('nexora_bm_plans', function (Blueprint $table): void {
                if (! Schema::hasColumn('nexora_bm_plans', 'accent')) {
                    $table->string('accent', 9)->default('');
                }
                if (! Schema::hasColumn('nexora_bm_plans', 'subtitle')) {
                    $table->string('subtitle', 120)->default('');
                }
                if (! Schema::hasColumn('nexora_bm_plans', 'button')) {
                    $table->string('button', 30)->default('');
                }
                if (! Schema::hasColumn('nexora_bm_plans', 'highlight')) {
                    $table->boolean('highlight')->default(false);
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('nexora_bm_categories')) {
            Schema::table('nexora_bm_categories', function (Blueprint $table): void {
                foreach (['accent', 'tagline'] as $column) {
                    if (Schema::hasColumn('nexora_bm_categories', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }

        if (Schema::hasTable('nexora_bm_plans')) {
            Schema::table('nexora_bm_plans', function (Blueprint $table): void {
                foreach (['accent', 'subtitle', 'button', 'highlight'] as $column) {
                    if (Schema::hasColumn('nexora_bm_plans', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }
    }
};
