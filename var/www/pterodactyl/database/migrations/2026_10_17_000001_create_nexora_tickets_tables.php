<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:24a1673a7b
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/* Nexora: Ticket System addon. Tickets with a server, a conversation and a rating at the end. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_tickets')) {
            Schema::create('nexora_tickets', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('user_id')->index();
                $table->unsignedInteger('server_id')->nullable()->index();
                $table->string('subject', 191);
                $table->string('category', 32)->default('other');
                $table->string('priority', 16)->default('normal');
                $table->string('status', 16)->default('open')->index();
                $table->unsignedTinyInteger('rating')->nullable();
                $table->text('rating_comment')->nullable();
                $table->timestamp('rated_at')->nullable();
                $table->unsignedInteger('closed_by')->nullable();
                $table->timestamp('closed_at')->nullable();
                $table->timestamp('last_reply_at')->nullable();
                $table->boolean('last_reply_staff')->default(false);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_ticket_messages')) {
            Schema::create('nexora_ticket_messages', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedBigInteger('ticket_id')->index();
                $table->unsignedInteger('user_id');
                $table->boolean('is_staff')->default(false);
                $table->text('body');
                $table->text('images')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_ticket_messages');
        Schema::dropIfExists('nexora_tickets');
    }
};
