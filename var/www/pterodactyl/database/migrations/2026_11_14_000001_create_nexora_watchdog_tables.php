<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:f5e7943d97
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora 1.8.29:
 *   nexora_watchdog          Server Watchdog + Public Status Page: the settings of a server and what the watchdog saw last.
 *   nexora_watchdog_uptime   One row per server and hour: minutes online / down / stopped, most players.
 *   nexora_watchdog_events   Crashes, freezes, restarts and recoveries (the timeline of the Watchdog page).
 *   nexora_shared_logs       Log Doctor: console logs shared as a link (IPs and secrets removed).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_watchdog')) {
            Schema::create('nexora_watchdog', function (Blueprint $table): void {
                $table->unsignedInteger('server_id')->primary();
                // settings
                $table->boolean('auto_restart')->default(true);
                $table->boolean('freeze_check')->default(false);
                $table->unsignedTinyInteger('freeze_minutes')->default(3);
                $table->unsignedTinyInteger('max_restarts')->default(3);
                $table->boolean('notify_panel')->default(true);
                $table->text('discord_webhook')->nullable();
                $table->string('discord_events', 200)->default('crash,freeze,restart_failed,recovered');
                $table->string('discord_mention', 80)->default('');
                $table->boolean('status_page')->default(false);
                $table->string('status_slug', 40)->nullable()->unique();
                $table->boolean('status_address')->default(true);
                $table->boolean('status_players')->default(true);
                $table->string('status_text', 300)->default('');
                // what the watchdog saw last
                $table->string('last_state', 20)->default('');
                $table->unsignedBigInteger('last_uptime')->default(0);
                $table->boolean('want_running')->default(false);
                $table->timestamp('last_running_at')->nullable();
                $table->timestamp('down_since')->nullable();
                $table->string('down_reason', 20)->default('');
                $table->unsignedTinyInteger('query_fails')->default(0);
                $table->boolean('query_known')->default(false);
                $table->integer('players')->nullable();
                $table->unsignedTinyInteger('restart_attempts')->default(0);
                $table->timestamp('last_restart_at')->nullable();
                $table->timestamp('checked_at')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_watchdog_uptime')) {
            Schema::create('nexora_watchdog_uptime', function (Blueprint $table): void {
                $table->unsignedInteger('server_id');
                $table->timestamp('hour');
                $table->unsignedSmallInteger('up')->default(0);
                $table->unsignedSmallInteger('down')->default(0);
                $table->unsignedSmallInteger('idle')->default(0);
                $table->unsignedInteger('players_max')->default(0);
                $table->primary(['server_id', 'hour']);
                $table->index('hour');
            });
        }

        if (! Schema::hasTable('nexora_watchdog_events')) {
            Schema::create('nexora_watchdog_events', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('server_id');
                $table->string('type', 20);
                $table->string('message', 300)->default('');
                $table->unsignedInteger('duration')->nullable();
                $table->timestamp('created_at')->useCurrent();
                $table->index(['server_id', 'created_at']);
            });
        }

        if (! Schema::hasTable('nexora_shared_logs')) {
            Schema::create('nexora_shared_logs', function (Blueprint $table): void {
                $table->string('id', 16)->primary();
                $table->unsignedInteger('server_id')->index();
                $table->unsignedInteger('user_id')->index();
                $table->string('title', 120)->default('');
                $table->string('game', 40)->default('');
                $table->unsignedInteger('lines')->default(0);
                $table->longText('content');
                $table->text('findings')->nullable();
                $table->unsignedInteger('views')->default(0);
                $table->timestamp('created_at')->useCurrent();
                $table->timestamp('expires_at')->index();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_shared_logs');
        Schema::dropIfExists('nexora_watchdog_events');
        Schema::dropIfExists('nexora_watchdog_uptime');
        Schema::dropIfExists('nexora_watchdog');
    }
};
