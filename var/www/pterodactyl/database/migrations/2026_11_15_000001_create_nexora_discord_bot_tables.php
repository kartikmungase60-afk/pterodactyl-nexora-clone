<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:dd542d3e25
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora 1.8.30 - Discord Bot addon:
 *   nexora_discord_links    A panel account linked to a Discord account (one each way), with the user's bot options.
 *   nexora_discord_boards   Live status messages of a server in a Discord channel (/statusboard), kept up to date by the bot.
 *   nexora_discord_outbox   Messages the bot still has to deliver (watchdog alerts as DMs).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_discord_links')) {
            Schema::create('nexora_discord_links', function (Blueprint $table): void {
                $table->id();
                $table->unsignedInteger('user_id')->unique();
                $table->string('discord_id', 32)->unique();
                $table->string('discord_name', 100)->default('');
                $table->string('discord_avatar', 300)->default('');
                $table->string('via', 16)->default('code');
                $table->boolean('dm_alerts')->default(true);
                $table->timestamp('last_used_at')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_discord_boards')) {
            Schema::create('nexora_discord_boards', function (Blueprint $table): void {
                $table->id();
                $table->string('guild_id', 32)->index();
                $table->string('channel_id', 32);
                $table->string('message_id', 32)->nullable();
                $table->unsignedInteger('server_id')->index();
                $table->unsignedInteger('user_id')->index();
                $table->unsignedSmallInteger('failures')->default(0);
                $table->timestamp('refreshed_at')->nullable();
                $table->timestamps();
                $table->unique(['channel_id', 'server_id']);
            });
        }

        if (! Schema::hasTable('nexora_discord_outbox')) {
            Schema::create('nexora_discord_outbox', function (Blueprint $table): void {
                $table->id();
                $table->string('kind', 16)->default('dm');
                $table->string('target', 32);
                $table->mediumText('payload');
                $table->unsignedTinyInteger('attempts')->default(0);
                $table->timestamp('available_at')->nullable();
                $table->timestamp('created_at')->nullable();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_discord_outbox');
        Schema::dropIfExists('nexora_discord_boards');
        Schema::dropIfExists('nexora_discord_links');
    }
};
