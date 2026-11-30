<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d5619d5eee
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/* Nexora: Recycle Bin addon. One row per deleted file or folder that waits in the server's trash folder. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_recycle_items')) {
            Schema::create('nexora_recycle_items', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('server_id')->index();
                $table->unsignedInteger('user_id')->nullable();
                $table->string('name', 255);
                $table->string('path', 1000);
                $table->string('trash_name', 255);
                $table->boolean('is_dir')->default(false);
                $table->unsignedBigInteger('size')->default(0);
                $table->timestamp('deleted_at')->useCurrent();
                $table->timestamp('expires_at')->index();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_recycle_items');
    }
};
