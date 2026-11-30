<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:3af0581faf
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: Free Servers addon. One row per server a user created for free: its resources,
 * the renew timer (or the player activity), and the suspension / deletion countdown.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('nexora_free_servers')) {
            return;
        }
        Schema::create('nexora_free_servers', function (Blueprint $table): void {
            $table->bigIncrements('id');
            $table->unsignedInteger('server_id')->unique();
            $table->unsignedInteger('user_id')->index();
            $table->unsignedInteger('egg_id')->nullable();
            $table->unsignedInteger('location_id')->nullable();
            $table->unsignedInteger('memory')->default(0);
            $table->unsignedInteger('cpu')->default(0);
            $table->unsignedInteger('disk')->default(0);
            // Renew timer
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamp('renewed_at')->nullable();
            $table->timestamp('reminded_at')->nullable();
            // Player activity
            $table->timestamp('last_player_at')->nullable();
            $table->timestamp('idle_since')->nullable();
            $table->timestamp('checked_at')->nullable();
            $table->unsignedSmallInteger('players')->nullable();
            // Suspension and deletion (only suspensions made by this addon)
            $table->timestamp('suspended_at')->nullable()->index();
            $table->string('suspend_reason', 16)->nullable();
            $table->timestamp('delete_at')->nullable();
            $table->timestamp('deletion_notified_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_free_servers');
    }
};
