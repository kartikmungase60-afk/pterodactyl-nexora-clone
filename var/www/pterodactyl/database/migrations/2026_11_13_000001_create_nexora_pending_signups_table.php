<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e615e07417
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/* Nexora 1.8.27: sign ups that wait for the e-mail link (Theme Editor -> Sign In Page -> Sign Up -> Confirm E-mail). */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_pending_signups')) {
            Schema::create('nexora_pending_signups', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->string('token', 64)->unique();
                $table->string('email', 191)->index();
                $table->string('username', 191)->index();
                $table->text('data');
                $table->timestamp('expires_at')->index();
                $table->timestamp('created_at')->useCurrent();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_pending_signups');
    }
};
