<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:c4b1bae078
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: All-in-One Website (Theme Editor → Addons → All-in-One Website, Admin → Manage Website).
 *   nexora_website   the website settings (hero, sections, FAQ, navbar, footer) as JSON
 *   nexora_pages     custom pages (/home/<slug>): text pages (terms, privacy...) or redirects
 *   nexora_reviews   customer reviews shown on /home (added by admins or sent by users, approved by admins)
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_website')) {
            Schema::create('nexora_website', function (Blueprint $table): void {
                $table->string('key', 64)->primary();
                $table->longText('value');
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_pages')) {
            Schema::create('nexora_pages', function (Blueprint $table): void {
                $table->increments('id');
                $table->string('slug', 80)->unique();
                $table->string('title', 120);
                $table->string('type', 12)->default('page'); // page | redirect
                $table->longText('content')->nullable();
                $table->string('url', 500)->default('');
                $table->boolean('new_tab')->default(false);
                $table->string('place', 12)->default('footer'); // none | navbar | footer | both
                $table->unsignedInteger('sort')->default(0);
                $table->boolean('visible')->default(true);
                $table->timestamps();
            });

            $now = now();
            $brand = 'our company';
            $pages = [
                ['terms', 'Terms of Service', "## 1. Introduction\nThese terms apply to every service ordered on this website. By ordering a service you accept them.\n\n## 2. Services\nWe provide game servers with the resources of the plan you ordered. Resources are reserved for you for the paid period.\n\n## 3. Payments and renewals\nServices are paid in advance. A renewal invoice is created a few days before the due date. Unpaid services are suspended after the due date and deleted some days later, together with their files.\n\n## 4. Acceptable use\nYou may not use the services for anything illegal, for attacks on other networks, for mining cryptocurrency or for anything that harms our infrastructure or other customers.\n\n## 5. Backups\nYou are responsible for your own data. Use the backups of the panel to keep copies of your files.\n\n## 6. Changes\nWe may change these terms. The current version is always on this page.\n\n*Edit this page in Admin → Manage Website → Pages.*"],
                ['privacy', 'Privacy Policy', "## What we collect\nYour name, e-mail address and the data you need for your servers. Payments are handled by Stripe and PayPal; we never see your card number.\n\n## Why\nTo provide your services, send invoices and important messages, and to keep the platform secure.\n\n## Sharing\nWe never sell your data. It is only shared with the payment providers you choose and when the law requires it.\n\n## Your rights\nYou can ask for a copy of your data or for its deletion at any time by contacting support.\n\n*Edit this page in Admin → Manage Website → Pages.*"],
                ['refund', 'Refund Policy', "## Refunds\nIf you are not happy with your server, contact support within 48 hours of your first payment and we will refund it.\n\n## Renewals\nRenewal payments are not refunded, but you can cancel a service at any time; it stays active until the end of the paid period.\n\n*Edit this page in Admin → Manage Website → Pages.*"],
                ['sla', 'Service Level Agreement', "## Uptime\nWe aim for 99.9% network uptime every month.\n\n## Maintenance\nPlanned maintenance is announced in advance and done at times with the fewest players online.\n\n*Edit this page in Admin → Manage Website → Pages.*"],
            ];
            foreach ($pages as $i => [$slug, $title, $content]) {
                DB::table('nexora_pages')->insert([
                    'slug' => $slug, 'title' => $title, 'type' => 'page', 'content' => str_replace('our company', $brand, $content),
                    'url' => '', 'new_tab' => false, 'place' => 'footer', 'sort' => $i, 'visible' => true, 'created_at' => $now, 'updated_at' => $now,
                ]);
            }
            DB::table('nexora_pages')->insert([
                'slug' => 'discord', 'title' => 'Discord', 'type' => 'redirect', 'content' => null, 'url' => 'https://discord.com',
                'new_tab' => true, 'place' => 'none', 'sort' => 10, 'visible' => true, 'created_at' => $now, 'updated_at' => $now,
            ]);
        }

        if (! Schema::hasTable('nexora_reviews')) {
            Schema::create('nexora_reviews', function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('user_id')->nullable()->index();
                $table->string('name', 60);
                $table->string('subtitle', 80)->default('');
                $table->string('avatar', 500)->default('');
                $table->unsignedTinyInteger('rating')->default(5);
                $table->text('text');
                $table->boolean('approved')->default(false)->index();
                $table->unsignedInteger('sort')->default(0);
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_reviews');
        Schema::dropIfExists('nexora_pages');
        Schema::dropIfExists('nexora_website');
    }
};
