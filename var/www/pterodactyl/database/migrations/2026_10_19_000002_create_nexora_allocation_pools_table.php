<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ad205d81da
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: allocation pools (Admin → Nodes). A pool is a port range of one node that belongs to
 * some eggs, e.g. "Minecraft 25565-25665" or "FiveM 30120-30220". New servers of those eggs get a
 * free port from their pool automatically.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('nexora_allocation_pools')) {
            return;
        }
        Schema::create('nexora_allocation_pools', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('node_id')->index();
            $table->string('name', 60);
            $table->string('color', 7)->nullable();
            $table->string('game', 32)->nullable();
            // Comma separated egg ids.
            $table->text('eggs');
            // "25565-25665,25700"
            $table->string('ports', 255);
            // Only allocations on this IP (empty: every IP of the node).
            $table->string('ip', 64)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_allocation_pools');
    }
};
