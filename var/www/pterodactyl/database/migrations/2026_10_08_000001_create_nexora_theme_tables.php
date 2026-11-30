<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:2fb2f152f8
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora theme tables. If the panel still has the tables of the theme's previous
 * name (Luna), they are renamed instead, so settings, egg images and linked
 * Google/Discord accounts are kept.
 */
return new class extends Migration
{
    private const string LEGACY_MIGRATION = '2026_10_08_000001_create_luna_theme_tables';

    public function up(): void
    {
        if (Schema::hasTable('luna_settings') && ! Schema::hasTable('nexora_settings')) {
            Schema::rename('luna_settings', 'nexora_settings');
            DB::table('nexora_settings')->where('value', 'like', '/luna/uploads/%')->update([
                'value' => DB::raw("REPLACE(value, '/luna/uploads/', '/nexora/uploads/')"),
            ]);
        }
        if (Schema::hasTable('luna_social_accounts') && ! Schema::hasTable('nexora_social_accounts')) {
            Schema::rename('luna_social_accounts', 'nexora_social_accounts');
        }
        DB::table('migrations')->where('migration', self::LEGACY_MIGRATION)->delete();

        if (! Schema::hasTable('nexora_settings')) {
            Schema::create('nexora_settings', function (Blueprint $table): void {
                $table->string('key', 191)->primary();
                $table->longText('value')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_social_accounts')) {
            Schema::create('nexora_social_accounts', function (Blueprint $table): void {
                $table->id();
                $table->unsignedBigInteger('user_id')->index();
                $table->string('provider', 32);
                $table->string('provider_id', 191);
                $table->timestamps();

                $table->unique(['provider', 'provider_id']);
            });
        }

        // The old default site name becomes the new one; a custom name is left alone.
        DB::table('nexora_settings')->where('key', 'site_name')->where('value', 'Luna Theme')->update(['value' => 'Nexora']);
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_social_accounts');
        Schema::dropIfExists('nexora_settings');
    }
};
