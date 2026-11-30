<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ead1d9b625
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/* Nexora: colour and icon of dashboard folders. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_server_folders')) {
            return;
        }
        Schema::table('nexora_server_folders', function (Blueprint $table): void {
            if (! Schema::hasColumn('nexora_server_folders', 'color')) {
                $table->string('color', 7)->nullable();
            }
            if (! Schema::hasColumn('nexora_server_folders', 'icon')) {
                $table->string('icon', 40)->nullable();
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('nexora_server_folders')) {
            return;
        }
        Schema::table('nexora_server_folders', function (Blueprint $table): void {
            foreach (['color', 'icon'] as $column) {
                if (Schema::hasColumn('nexora_server_folders', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
