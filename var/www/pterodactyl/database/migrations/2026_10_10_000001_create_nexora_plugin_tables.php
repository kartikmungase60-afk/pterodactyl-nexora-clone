<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:b5de155620
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora plugin installer: remembers which jar in a server's plugins folder came from
 * which project, so the Plugins page can show "Installed" / "Update" and replace the
 * old jar when a plugin is updated.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_server_plugins')) {
            Schema::create('nexora_server_plugins', function (Blueprint $table): void {
                $table->id();
                $table->unsignedBigInteger('server_id')->index();
                $table->string('source', 16);
                $table->string('project_id', 128);
                $table->string('name', 191);
                $table->string('version', 191)->default('');
                $table->string('file', 191);
                $table->string('icon', 500)->default('');
                $table->timestamps();

                $table->unique(['server_id', 'source', 'project_id']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_server_plugins');
    }
};
