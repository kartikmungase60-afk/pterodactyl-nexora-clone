<?php
/* nxw:NXW-DF8D8908298B */

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d1ba865ebd
 */

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: own flag per location (Admin -> Locations). "country" = a flag picked by hand
 * (two letter code, overrides the automatic one), "image" = an uploaded flag picture.
 * The panel's own `locations` table is not changed.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('nexora_location_flags')) {
            return;
        }
        Schema::create('nexora_location_flags', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('location_id')->unique();
            $table->string('country', 8)->nullable();
            $table->string('image', 191)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_location_flags');
    }
};
