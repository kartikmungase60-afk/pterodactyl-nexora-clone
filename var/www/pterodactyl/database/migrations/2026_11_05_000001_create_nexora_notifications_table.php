<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ea2e1d9a97
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: in-panel notifications (the bell in the top bar and /?notifications=1).
 *
 *   nexora_notifications   one row per notification of a user; read_at = when it was read (null = unread),
 *                          group_key merges notifications about the same thing that arrive together
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_notifications')) {
            Schema::create('nexora_notifications', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('user_id');
                $table->string('type', 40);
                $table->string('icon', 40)->default('bell');
                $table->string('tone', 12)->default('accent');
                $table->string('title', 190);
                $table->text('body')->nullable();
                $table->string('url', 500)->default('');
                $table->text('data')->nullable();
                $table->string('group_key', 120)->nullable();
                $table->timestamp('read_at')->nullable();
                $table->timestamps();
                $table->index(['user_id', 'id']);
                $table->index(['user_id', 'read_at']);
                $table->index(['user_id', 'group_key']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_notifications');
    }
};
