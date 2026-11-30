<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:9ec0cd7f63
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: SFTP Alias of a node (Admin → Nodes → a node → Settings, below the FQDN).
 * The alias is the address players see in Settings → SFTP and in the FileZilla / WinSCP buttons.
 * It lives in its own table, so the panel's own "nodes" table is not changed.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('nexora_node_sftp')) {
            return;
        }
        Schema::create('nexora_node_sftp', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('node_id')->unique();
            $table->string('alias', 191);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_node_sftp');
    }
};
