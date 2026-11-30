<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:829ebd083b
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora 1.8.22: suspension reasons (shown to the owner), roles (ranks with permissions), the role of each user,
 * and the visits of the demo account per day.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_server_suspensions')) {
            Schema::create('nexora_server_suspensions', function (Blueprint $table): void {
                $table->unsignedInteger('server_id')->primary();
                $table->string('reason', 500)->default('');
                $table->unsignedInteger('by_user_id')->nullable();
                $table->timestamp('created_at')->useCurrent();
            });
        }
        if (! Schema::hasTable('nexora_roles')) {
            Schema::create('nexora_roles', function (Blueprint $table): void {
                $table->increments('id');
                $table->string('name', 40);
                $table->string('color', 9)->default('#64748b');
                $table->string('icon', 40)->default('user');
                $table->text('permissions');
                $table->unsignedInteger('sort')->default(0);
                $table->string('builtin', 10)->nullable()->unique();
                $table->timestamps();
            });
        }
        if (! Schema::hasTable('nexora_user_roles')) {
            Schema::create('nexora_user_roles', function (Blueprint $table): void {
                $table->unsignedInteger('user_id')->primary();
                $table->unsignedInteger('role_id')->index();
                $table->timestamp('created_at')->useCurrent();
            });
        }
        if (! Schema::hasTable('nexora_demo_visits')) {
            Schema::create('nexora_demo_visits', function (Blueprint $table): void {
                $table->date('day')->primary();
                $table->unsignedInteger('visits')->default(0);
                $table->unsignedInteger('uniques')->default(0);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_demo_visits');
        Schema::dropIfExists('nexora_user_roles');
        Schema::dropIfExists('nexora_roles');
        Schema::dropIfExists('nexora_server_suspensions');
    }
};
