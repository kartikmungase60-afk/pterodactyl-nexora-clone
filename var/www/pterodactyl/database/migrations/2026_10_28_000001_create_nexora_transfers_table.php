<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:8467808217
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Server Transfer addon: one row per transfer of files from another host (SFTP) into a server.
 * Passwords and private keys are never stored, only the host, user and folders.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('nexora_transfers')) {
            return;
        }

        Schema::create('nexora_transfers', function (Blueprint $table): void {
            $table->bigIncrements('id');
            $table->unsignedInteger('server_id')->index();
            $table->unsignedInteger('user_id');
            $table->string('host', 253);
            $table->unsignedSmallInteger('port')->default(22);
            $table->string('username', 128);
            $table->string('remote_path', 1000)->default('/');
            $table->string('dest_path', 500)->default('/');
            // queued, running, done, partial (some files failed), failed, cancelled
            $table->string('status', 16)->default('queued');
            $table->unsignedInteger('files_done')->default(0);
            $table->unsignedInteger('files_total')->default(0);
            $table->unsignedInteger('files_failed')->default(0);
            $table->unsignedBigInteger('bytes_done')->default(0);
            $table->unsignedBigInteger('bytes_total')->default(0);
            $table->string('current', 500)->nullable();
            $table->text('error')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_transfers');
    }
};
