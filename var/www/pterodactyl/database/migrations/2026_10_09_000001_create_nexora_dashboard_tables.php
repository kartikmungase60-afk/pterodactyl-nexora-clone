<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:55eda34f14
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora dashboard: every user has their own server folders. A server is in at
 * most one folder per user; servers without a folder show in the "Servers" group.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_server_folders')) {
            Schema::create('nexora_server_folders', function (Blueprint $table): void {
                $table->id();
                $table->unsignedBigInteger('user_id')->index();
                $table->string('name', 64);
                $table->unsignedInteger('sort')->default(0);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_server_folder_items')) {
            Schema::create('nexora_server_folder_items', function (Blueprint $table): void {
                $table->id();
                $table->unsignedBigInteger('user_id');
                $table->unsignedBigInteger('folder_id')->index();
                $table->unsignedBigInteger('server_id');
                $table->timestamps();

                $table->unique(['user_id', 'server_id']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_server_folder_items');
        Schema::dropIfExists('nexora_server_folders');
    }
};
