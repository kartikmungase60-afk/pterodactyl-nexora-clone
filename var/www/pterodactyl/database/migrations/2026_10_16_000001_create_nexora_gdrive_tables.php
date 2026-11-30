<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:52f8780a33
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/* Nexora: Google Drive backups addon. One Drive connection per server, and the list of backups copied to it. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_gdrive_connections')) {
            Schema::create('nexora_gdrive_connections', function (Blueprint $table): void {
                $table->unsignedInteger('server_id')->primary();
                $table->unsignedInteger('user_id');
                $table->string('email', 191)->nullable();
                $table->string('name', 191)->nullable();
                $table->string('picture', 500)->nullable();
                $table->text('refresh_token');
                $table->string('folder_id', 128)->nullable();
                $table->string('folder_name', 191)->default('Pterodactyl Backups');
                $table->boolean('copy_new')->default(true);
                $table->boolean('auto_enabled')->default(false);
                $table->unsignedInteger('auto_interval')->default(1440);
                $table->unsignedTinyInteger('auto_hour')->default(3);
                $table->unsignedSmallInteger('keep')->default(5);
                $table->boolean('delete_local')->default(false);
                $table->timestamp('last_auto_at')->nullable();
                $table->timestamp('next_auto_at')->nullable();
                $table->text('last_error')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_gdrive_files')) {
            Schema::create('nexora_gdrive_files', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('server_id')->index();
                $table->char('backup_uuid', 36)->unique();
                $table->string('name', 191)->default('');
                $table->unsignedBigInteger('bytes')->default(0);
                $table->string('drive_file_id', 128)->nullable();
                // waiting (the backup is still being made), queued, uploading, done, failed
                $table->string('status', 16)->default('queued');
                $table->unsignedTinyInteger('progress')->default(0);
                $table->text('error')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_gdrive_files');
        Schema::dropIfExists('nexora_gdrive_connections');
    }
};
