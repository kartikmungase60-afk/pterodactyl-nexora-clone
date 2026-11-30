<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:8e83a1d20b
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Account -> Active sessions: one row per signed-in browser of a user. The session id is stored only as a
 * hash (to recognise the browser) and encrypted with the panel key (to be able to sign that session out).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('nexora_user_sessions')) {
            return;
        }

        Schema::create('nexora_user_sessions', function (Blueprint $table): void {
            $table->bigIncrements('id');
            $table->unsignedInteger('user_id')->index();
            $table->string('session_hash', 64)->unique();
            $table->text('session_enc');
            $table->string('ip', 45)->default('');
            $table->string('user_agent', 255)->default('');
            $table->string('browser', 40)->default('');
            $table->string('os', 40)->default('');
            $table->string('device', 12)->default('computer');
            $table->timestamp('last_active_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_user_sessions');
    }
};
