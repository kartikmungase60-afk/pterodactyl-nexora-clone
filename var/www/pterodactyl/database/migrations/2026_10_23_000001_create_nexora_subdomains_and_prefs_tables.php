<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:0f55644c58
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora:
 *   nexora_subdomains   Subdomains addon: play.example.com → a server, as Cloudflare DNS records.
 *   nexora_user_prefs   Small per-user settings, e.g. the order of the server menu in the sidebar.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_subdomains')) {
            Schema::create('nexora_subdomains', function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('server_id')->index();
                $table->string('name', 63);
                $table->string('domain', 190);
                $table->string('zone_id', 64);
                $table->string('target', 255)->default('');
                $table->unsignedInteger('port')->default(0);
                // Cloudflare record ids: {"main": "...", "srv": "..."}
                $table->text('records');
                $table->timestamps();
                $table->unique(['name', 'domain']);
            });
        }
        if (! Schema::hasTable('nexora_user_prefs')) {
            Schema::create('nexora_user_prefs', function (Blueprint $table): void {
                $table->unsignedInteger('user_id');
                $table->string('key', 40);
                $table->text('value');
                $table->timestamps();
                $table->primary(['user_id', 'key']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_subdomains');
        Schema::dropIfExists('nexora_user_prefs');
    }
};
