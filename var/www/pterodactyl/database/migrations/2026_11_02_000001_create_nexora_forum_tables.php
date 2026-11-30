<?php
/* nxw:NXW-DF8D8908298B */

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:abd712da53
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: Community Forum addon. Categories, threads, replies, helpful votes, reports,
 * forum members (verified badge, title, bans), blocked words log and the forum settings.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_forum_categories')) {
            Schema::create('nexora_forum_categories', function (Blueprint $table): void {
                $table->increments('id');
                $table->string('name', 80);
                $table->string('slug', 80)->unique();
                $table->string('description', 255)->default('');
                $table->string('icon', 48)->default('comments');
                $table->string('color', 16)->default('#6366f1');
                $table->integer('sort')->default(0);
                $table->boolean('staff_only')->default(false);
                $table->timestamps();
            });

            $now = now();
            $defaults = [
                ['Announcements', 'announcements', 'News and updates from the team.', 'bullhorn', '#f59e0b', true],
                ['Help & Support', 'help', 'Ask about a problem and get help from the community.', 'life-ring', '#6366f1', false],
                ['Game Servers', 'game-servers', 'Configs, plugins, mods and tips for your game servers.', 'gamepad', '#22c55e', false],
                ['Guides & Tutorials', 'guides', 'Step by step guides written by members.', 'book-open', '#0ea5e9', false],
                ['Showcase', 'showcase', 'Show the server or project you are proud of.', 'star', '#ec4899', false],
                ['Off-Topic', 'off-topic', 'Everything else. Keep it friendly.', 'mug-hot', '#a855f7', false],
            ];
            foreach ($defaults as $i => [$name, $slug, $description, $icon, $color, $staff]) {
                DB::table('nexora_forum_categories')->insert([
                    'name' => $name, 'slug' => $slug, 'description' => $description, 'icon' => $icon, 'color' => $color,
                    'sort' => $i, 'staff_only' => $staff, 'created_at' => $now, 'updated_at' => $now,
                ]);
            }
        }

        if (! Schema::hasTable('nexora_forum_threads')) {
            Schema::create('nexora_forum_threads', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('category_id')->index();
                $table->unsignedInteger('user_id')->index();
                $table->string('title', 150);
                $table->text('body');
                $table->text('images')->nullable();
                $table->boolean('pinned')->default(false);
                $table->boolean('locked')->default(false);
                $table->boolean('solved')->default(false)->index();
                $table->unsignedBigInteger('solution_post_id')->nullable();
                $table->unsignedInteger('views')->default(0);
                $table->unsignedInteger('replies')->default(0);
                $table->unsignedInteger('last_user_id')->nullable();
                $table->timestamp('last_post_at')->nullable()->index();
                $table->timestamp('edited_at')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_forum_posts')) {
            Schema::create('nexora_forum_posts', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedBigInteger('thread_id')->index();
                $table->unsignedInteger('user_id')->index();
                $table->text('body');
                $table->text('images')->nullable();
                $table->timestamp('edited_at')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_forum_likes')) {
            Schema::create('nexora_forum_likes', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->string('target', 8);
                $table->unsignedBigInteger('target_id');
                $table->unsignedInteger('user_id');
                $table->timestamp('created_at')->nullable();
                $table->unique(['target', 'target_id', 'user_id'], 'nx_forum_like_unique');
                $table->index(['target', 'target_id'], 'nx_forum_like_target');
            });
        }

        if (! Schema::hasTable('nexora_forum_members')) {
            Schema::create('nexora_forum_members', function (Blueprint $table): void {
                $table->unsignedInteger('user_id')->primary();
                $table->boolean('verified')->default(false);
                $table->string('title', 32)->nullable();
                $table->timestamp('banned_until')->nullable();
                $table->string('ban_reason', 255)->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_forum_reports')) {
            Schema::create('nexora_forum_reports', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('user_id');
                $table->unsignedBigInteger('thread_id')->index();
                $table->unsignedBigInteger('post_id')->nullable();
                $table->string('reason', 500);
                $table->string('status', 12)->default('open')->index();
                $table->unsignedInteger('handled_by')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_forum_flags')) {
            Schema::create('nexora_forum_flags', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('user_id')->index();
                $table->string('words', 255);
                $table->string('excerpt', 300);
                $table->timestamp('created_at')->nullable()->index();
            });
        }

        if (! Schema::hasTable('nexora_forum_settings')) {
            Schema::create('nexora_forum_settings', function (Blueprint $table): void {
                $table->string('key', 64)->primary();
                $table->text('value');
            });
        }
    }

    public function down(): void
    {
        foreach (['settings', 'flags', 'reports', 'members', 'likes', 'posts', 'threads', 'categories'] as $t) {
            Schema::dropIfExists('nexora_forum_' . $t);
        }
    }
};
