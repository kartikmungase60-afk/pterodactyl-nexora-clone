<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:0d33f64e14
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: Rust Wipes (wipe schedules) and Rust Players (admin notes per player).
 *
 *   nexora_rust_wipes   one row per wipe schedule of a server; the scheduler warns the players in chat,
 *                       stops the server, wipes and starts it again (phase = where a running wipe is)
 *   nexora_rust_notes   notes the server's admins write about a player (by SteamID)
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_rust_wipes')) {
            Schema::create('nexora_rust_wipes', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('server_id')->index();
                $table->unsignedInteger('user_id')->nullable();
                $table->string('name', 60)->default('');
                $table->string('type', 16)->default('map');
                $table->string('frequency', 16)->default('weekly');
                $table->unsignedTinyInteger('weekday')->default(4);
                $table->unsignedTinyInteger('hour')->default(19);
                $table->unsignedTinyInteger('minute')->default(0);
                $table->string('timezone', 64)->default('UTC');
                $table->string('seed_mode', 10)->default('random');
                $table->string('seed_value', 12)->nullable();
                $table->string('warn', 60)->default('60,30,10,5,1');
                $table->string('message', 200)->default('');
                $table->boolean('start_after')->default(true);
                $table->boolean('enabled')->default(true);
                $table->timestamp('next_run_at')->nullable()->index();
                $table->timestamp('last_run_at')->nullable();
                $table->string('last_status', 16)->nullable();
                $table->string('last_message', 255)->nullable();
                $table->string('phase', 16)->default('idle');
                $table->timestamp('phase_at')->nullable();
                $table->string('warned', 60)->default('');
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_rust_notes')) {
            Schema::create('nexora_rust_notes', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('server_id');
                $table->string('steam_id', 20);
                $table->unsignedInteger('user_id')->nullable();
                $table->string('author', 120)->default('');
                $table->text('text');
                $table->timestamps();
                $table->index(['server_id', 'steam_id'], 'nx_rust_notes_player');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_rust_notes');
        Schema::dropIfExists('nexora_rust_wipes');
    }
};
