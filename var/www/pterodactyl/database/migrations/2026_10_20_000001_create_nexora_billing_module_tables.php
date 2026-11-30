<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:6822cd0556
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: Billing Module (Theme Editor → Addons → Billing Module, managed on Admin → Billing Module).
 *   categories   games shown on Billing → Games, with an image
 *   plans        plans inside a category: prices per billing cycle, resources, egg, nodes
 *   coupons      discount codes for the checkout
 *   services     what a user bought ("My Plans"), linked to the server that was created for it
 *   invoices     every payment: the first order and each renewal
 * Money is stored in cents.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_bm_categories')) {
            Schema::create('nexora_bm_categories', function (Blueprint $table): void {
                $table->increments('id');
                $table->string('name', 80);
                $table->string('description', 500)->default('');
                $table->string('image', 500)->default('');
                $table->string('icon', 60)->default('');
                $table->unsignedInteger('sort')->default(0);
                $table->boolean('visible')->default(true);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_bm_plans')) {
            Schema::create('nexora_bm_plans', function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('category_id')->index();
                $table->string('name', 80);
                $table->string('description', 1000)->default('');
                $table->string('image', 500)->default('');
                $table->string('badge', 30)->default('');
                $table->text('features')->nullable();
                // {"monthly": 500, "quarterly": 1400, ...} in cents
                $table->text('prices');
                $table->unsignedInteger('setup_fee')->default(0);
                $table->unsignedInteger('memory')->default(1024);
                $table->unsignedInteger('swap')->default(0);
                $table->unsignedInteger('disk')->default(5120);
                $table->unsignedInteger('cpu')->default(100);
                $table->unsignedInteger('io')->default(500);
                $table->unsignedInteger('databases')->default(0);
                $table->unsignedInteger('backups')->default(0);
                $table->unsignedInteger('allocations')->default(0);
                $table->unsignedInteger('egg_id');
                $table->string('docker_image', 300)->default('');
                $table->text('environment')->nullable();
                // comma separated node ids, '' = every node
                $table->string('nodes', 1000)->default('');
                $table->unsignedInteger('stock')->default(0);
                $table->unsignedInteger('sort')->default(0);
                $table->boolean('visible')->default(true);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_bm_coupons')) {
            Schema::create('nexora_bm_coupons', function (Blueprint $table): void {
                $table->increments('id');
                $table->string('code', 40)->unique();
                $table->string('type', 10)->default('percent'); // percent | fixed
                $table->unsignedInteger('value')->default(0);    // percent, or cents
                $table->boolean('recurring')->default(false);     // also on renewals
                $table->unsignedInteger('max_uses')->default(0);  // 0 = unlimited
                $table->unsignedInteger('uses')->default(0);
                $table->boolean('once_per_user')->default(true);
                $table->string('plans', 1000)->default('');        // '' = every plan
                $table->timestamp('expires_at')->nullable();
                $table->boolean('active')->default(true);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_bm_services')) {
            Schema::create('nexora_bm_services', function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('user_id')->index();
                $table->unsignedInteger('plan_id')->index();
                $table->unsignedInteger('server_id')->nullable()->index();
                $table->unsignedInteger('location_id')->nullable();
                $table->string('name', 60);
                // pending (not paid / not created yet), active, suspended, cancelled, terminated
                $table->string('status', 20)->default('pending')->index();
                $table->string('cycle', 20)->default('monthly');
                $table->unsignedInteger('price')->default(0); // recurring price in cents
                $table->unsignedInteger('coupon_id')->nullable();
                $table->timestamp('next_due_at')->nullable()->index();
                $table->boolean('cancel_at_end')->default(false);
                $table->timestamp('suspended_at')->nullable();
                $table->timestamp('terminated_at')->nullable();
                $table->string('provision_error', 500)->nullable();
                $table->unsignedInteger('provision_tries')->default(0);
                $table->timestamp('provision_at')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_bm_invoices')) {
            Schema::create('nexora_bm_invoices', function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('user_id')->index();
                $table->unsignedInteger('service_id')->nullable()->index();
                $table->string('type', 20)->default('new'); // new | renewal
                $table->string('status', 20)->default('unpaid')->index(); // unpaid | paid | cancelled | refunded
                $table->string('description', 255)->default('');
                $table->unsignedInteger('subtotal')->default(0);
                $table->unsignedInteger('discount')->default(0);
                $table->unsignedInteger('total')->default(0);
                $table->string('currency', 3)->default('EUR');
                $table->string('coupon', 40)->nullable();
                $table->string('cycle', 20)->nullable();
                $table->string('gateway', 20)->nullable();
                $table->string('gateway_ref', 191)->nullable()->index();
                $table->string('note', 255)->nullable();
                $table->timestamp('due_at')->nullable();
                $table->timestamp('paid_at')->nullable();
                $table->boolean('reminded')->default(false);
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        foreach (['nexora_bm_invoices', 'nexora_bm_services', 'nexora_bm_coupons', 'nexora_bm_plans', 'nexora_bm_categories'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
