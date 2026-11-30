<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:1a547fa2ac
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/* Nexora: AI Assistant addon. Messages and tokens per user and day (for the daily limit). Conversations are not stored. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_ai_usage')) {
            Schema::create('nexora_ai_usage', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('user_id');
                $table->date('day')->index();
                $table->unsignedInteger('messages')->default(0);
                $table->unsignedInteger('tokens')->default(0);
                $table->timestamps();
                $table->unique(['user_id', 'day'], 'nx_ai_usage_user_day');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_ai_usage');
    }
};
