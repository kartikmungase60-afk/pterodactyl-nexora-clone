<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:cfbd2811f8
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora 1.64.0, Free Servers: when the renew timer runs out the server is switched off and kept off
 * until it is renewed. stopped_at = when that happened (null = running normally).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_free_servers') || Schema::hasColumn('nexora_free_servers', 'stopped_at')) {
            return;
        }
        Schema::table('nexora_free_servers', function (Blueprint $table): void {
            $table->timestamp('stopped_at')->nullable()->after('suspend_reason');
        });
    }

    public function down(): void
    {
        if (Schema::hasTable('nexora_free_servers') && Schema::hasColumn('nexora_free_servers', 'stopped_at')) {
            Schema::table('nexora_free_servers', function (Blueprint $table): void {
                $table->dropColumn('stopped_at');
            });
        }
    }
};
