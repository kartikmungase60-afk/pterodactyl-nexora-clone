<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:14e8a8dac2
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Console\Scheduling\Schedule;

/**
 * The timed jobs of the theme, run by the panel's normal cron (php artisan schedule:run every minute):
 *
 *   nexora-gdrive         Google Drive backups addon (automatic backups, uploads)
 *   nexora-free-servers   Free Servers addon (renew timers, idle shutdown, suspension, deletion, e-mails)
 *   nexora-billing        Billing Module addon (renewal invoices, suspension, deletion, unpaid orders)
 *   nexora-subdomains     Subdomains addon (hourly: DNS records of deleted servers are removed)
 *   nexora-recycle        Recycle Bin addon (hourly: files older than the keep time are deleted for good)
 *   nexora-rust-wipes     Rust Wipes addon (wipe schedules: chat warnings, stop, wipe, start)
 *   nexora-watchdog       Server Watchdog (1.8.29): crashes, freezes, restarts, uptime, Discord alerts, shared log cleanup
 *   nexora-demo           Demo account (Admin → Users): reset on time even when nobody is using the demo
 *
 * Registered twice on purpose, guarded so it only happens once: from routes/nexora.php and from
 * the nexora:free-servers command, which Laravel finds by itself. The command keeps the jobs
 * running on panels where the routes are cached (php artisan route:cache / optimize), because a
 * cached route file is never executed.
 */
final class Scheduler
{
    private static bool $done = false;

    public static function register(Schedule $schedule): void
    {
        if (self::$done) {
            return;
        }
        self::$done = true;

        $schedule->call(static fn () => GdriveAuto::tick())->name('nexora-gdrive')->everyMinute()->withoutOverlapping(10);
        $schedule->call(static fn () => FreeServers::tick())->name('nexora-free-servers')->everyMinute()->withoutOverlapping(10);
        $schedule->call(static fn () => BillingModule::tick())->name('nexora-billing')->everyMinute()->withoutOverlapping(10);
        $schedule->call(static fn () => ProxmoxServers::tick())->name('nexora-proxmox')->everyMinute()->withoutOverlapping(10);
        $schedule->call(static fn () => RustWipes::tick())->name('nexora-rust-wipes')->everyMinute()->withoutOverlapping(20);
        $schedule->call(static fn () => Watchdog::tick())->name('nexora-watchdog')->everyMinute()->withoutOverlapping(5);
        // 1.8.32 Free Servers -> Hibernation: keeps the hibernation plugin on the free servers.
        $schedule->call(static fn () => FreeHibernation::tick())->name('nexora-free-hibernation')->everyMinute()->withoutOverlapping(3);
        // 1.8.30 Discord Bot: starts the bot when it is on but not running (only without the nexora-bot service).
        $schedule->call(static fn () => DiscordBot::supervise())->name('nexora-discord-bot')->everyMinute()->withoutOverlapping(2);
        $schedule->call(static fn () => RecycleBin::tick())->name('nexora-recycle')->hourly()->withoutOverlapping(30);
        $schedule->call(static fn () => Subdomains::tick())->name('nexora-subdomains')->hourly()->withoutOverlapping(30);
        // System Status (Admin -> Overview): proves that the cron runs, and every 5 minutes that the queue worker
        // picks up jobs (the job only writes the time it ran).
        $schedule->call(static fn () => SystemStatus::cronBeat())->name('nexora-heartbeat')->everyMinute();
        $schedule->call(static fn () => SystemStatus::sendQueueBeat())->name('nexora-queue-heartbeat')->everyFiveMinutes();
        $schedule->call(static function (): void {
            try {
                Demo::resetIfDue();
            } catch (\Throwable) {
                // logged inside; the next minute tries again
            }
        })->name('nexora-demo')->everyMinute()->withoutOverlapping(5);
    }

    /** Hooks register() into the schedule, now or as soon as the schedule is created. */
    public static function attach(): void
    {
        $app = app();
        if ($app->resolved(Schedule::class)) {
            self::register($app->make(Schedule::class));

            return;
        }
        $app->afterResolving(Schedule::class, static fn (Schedule $schedule) => self::register($schedule));
    }
}
