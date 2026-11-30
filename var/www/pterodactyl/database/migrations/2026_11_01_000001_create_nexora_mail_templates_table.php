<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:0e1bd9968c
 */

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: Mail Templates (Admin -> Mail Templates). One row per edited e-mail template, plus the row "_brand"
 * with the look of every e-mail (preset, logo, colours, footer). Templates that were never edited use the
 * built-in text, so this table starts empty.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('nexora_mail_templates')) {
            return;
        }
        Schema::create('nexora_mail_templates', function (Blueprint $table): void {
            $table->string('key', 64)->primary();
            $table->longText('data');
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_mail_templates');
    }
};
