<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:eb3bd98714
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: Free Servers addon, player activity for every game.
 *   check_method  how the players were counted last time (minecraft, source, bedrock, fivem, network, none)
 *   check_target  address:port that answered
 *   net_bytes     network counter (rx + tx) at net_at, to see if anyone is connected when the game can not be asked
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_free_servers')) {
            return;
        }
        Schema::table('nexora_free_servers', function (Blueprint $table): void {
            if (! Schema::hasColumn('nexora_free_servers', 'check_method')) {
                $table->string('check_method', 16)->nullable();
            }
            if (! Schema::hasColumn('nexora_free_servers', 'check_target')) {
                $table->string('check_target', 191)->nullable();
            }
            if (! Schema::hasColumn('nexora_free_servers', 'net_bytes')) {
                $table->unsignedBigInteger('net_bytes')->nullable();
            }
            if (! Schema::hasColumn('nexora_free_servers', 'net_at')) {
                $table->timestamp('net_at')->nullable();
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('nexora_free_servers')) {
            return;
        }
        Schema::table('nexora_free_servers', function (Blueprint $table): void {
            foreach (['check_method', 'check_target', 'net_bytes', 'net_at'] as $column) {
                if (Schema::hasColumn('nexora_free_servers', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
