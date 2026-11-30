<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:0a5502af94
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/* Nexora: details of linked Google / Discord accounts, shown on Account → Overview. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_social_accounts')) {
            return;
        }
        Schema::table('nexora_social_accounts', function (Blueprint $table): void {
            if (! Schema::hasColumn('nexora_social_accounts', 'email')) {
                $table->string('email', 191)->nullable();
            }
            if (! Schema::hasColumn('nexora_social_accounts', 'name')) {
                $table->string('name', 191)->nullable();
            }
            if (! Schema::hasColumn('nexora_social_accounts', 'avatar')) {
                $table->string('avatar', 500)->nullable();
            }
            if (! Schema::hasColumn('nexora_social_accounts', 'via')) {
                // signup = account created with it, auto = linked on sign in by e-mail, manual = linked on the account page
                $table->string('via', 16)->nullable();
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('nexora_social_accounts')) {
            return;
        }
        Schema::table('nexora_social_accounts', function (Blueprint $table): void {
            foreach (['email', 'name', 'avatar', 'via'] as $column) {
                if (Schema::hasColumn('nexora_social_accounts', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
