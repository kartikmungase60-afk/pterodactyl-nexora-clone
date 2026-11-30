<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:c28816cf33
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/* Nexora: custom live map address per server (Map Viewer addon). */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_server_maps')) {
            Schema::create('nexora_server_maps', function (Blueprint $table): void {
                $table->unsignedInteger('server_id')->primary();
                $table->string('url', 500);
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_server_maps');
    }
};
