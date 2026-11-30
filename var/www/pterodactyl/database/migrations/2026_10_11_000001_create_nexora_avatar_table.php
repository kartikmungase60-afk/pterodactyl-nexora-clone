<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:84708e841a
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/* Nexora: profile pictures uploaded on the account page. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_user_avatars')) {
            Schema::create('nexora_user_avatars', function (Blueprint $table): void {
                $table->unsignedBigInteger('user_id')->primary();
                $table->string('path', 255);
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_user_avatars');
    }
};
