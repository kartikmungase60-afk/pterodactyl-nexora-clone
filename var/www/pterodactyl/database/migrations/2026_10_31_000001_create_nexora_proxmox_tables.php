<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:6fff105a83
 */

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Nexora: Proxmox VPS & Dedicated addon (Theme Editor -> Addons -> Proxmox).
 *
 * nexora_proxmox_servers   one row per VPS / dedicated server a user owns. The machine itself lives
 *                          in Proxmox (a QEMU VM, an LXC container or a whole node); the row keeps the
 *                          owner, the plan values and the provisioning state.
 * nexora_proxmox_activity  what happened to the server (power, snapshots, reinstall...), shown to the owner.
 *
 * The panel's own `servers` table is not changed: Wings can not run virtual machines.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('nexora_proxmox_servers')) {
            Schema::create('nexora_proxmox_servers', function (Blueprint $table): void {
                $table->increments('id');
                $table->char('uuid', 36)->unique();
                $table->string('short', 8)->unique();
                $table->string('name', 80);
                $table->string('description', 255)->nullable();
                $table->unsignedInteger('owner_id')->index();
                // vps | dedicated
                $table->string('kind', 16)->default('vps');
                // qemu | lxc | node
                $table->string('virt', 8)->default('qemu');
                $table->string('node', 64);
                $table->unsignedInteger('vmid')->nullable();
                $table->unsignedInteger('template_vmid')->nullable();
                $table->string('os', 40)->default('');
                $table->string('os_label', 80)->default('');
                $table->string('hostname', 120)->default('');
                $table->string('username', 32)->default('root');
                $table->unsignedSmallInteger('cores')->default(1);
                $table->unsignedInteger('memory')->default(1024);
                $table->unsignedInteger('disk')->default(20);
                $table->unsignedInteger('bandwidth')->default(0);
                $table->string('ip', 64)->nullable();
                $table->string('gateway', 64)->nullable();
                $table->unsignedTinyInteger('cidr')->nullable();
                $table->string('ip6', 64)->nullable();
                // provisioning | active | suspended | failed
                $table->string('status', 16)->default('provisioning')->index();
                $table->string('step', 24)->nullable();
                $table->string('task', 191)->nullable();
                $table->text('error')->nullable();
                // encrypted JSON: password, ssh keys, storage, bridge... cleared once provisioning is done
                $table->text('pending')->nullable();
                $table->timestamp('suspended_at')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('nexora_proxmox_activity')) {
            Schema::create('nexora_proxmox_activity', function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('server_id')->index();
                $table->unsignedInteger('user_id')->nullable();
                $table->string('event', 48);
                $table->string('detail', 255)->default('');
                $table->string('ip', 45)->nullable();
                $table->timestamp('created_at')->nullable()->index();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('nexora_proxmox_activity');
        Schema::dropIfExists('nexora_proxmox_servers');
    }
};
