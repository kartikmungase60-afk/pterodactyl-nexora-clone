<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:94e45d5b5d
 */

declare(strict_types=1);

namespace Pterodactyl\Console\Commands\Nexora;

use Illuminate\Console\Command;
use Pterodactyl\Nexora\FreeServers;
use Pterodactyl\Nexora\Scheduler;
use Pterodactyl\Models\Server;

/**
 * php artisan nexora:free-servers                 run the Free Servers timers once, right now
 * php artisan nexora:free-servers --check=<id>    show the renew timer of a server (nothing is changed)
 *
 * Laravel finds this command by itself (app/Console/Commands). Creating it also attaches the
 * theme's timed jobs to the panel's schedule, so they run even when the routes are cached.
 */
class FreeServersCommand extends Command
{
    protected $signature = 'nexora:free-servers {--check= : Server id, short id or uuid to show its renew timer}';

    protected $description = 'Nexora theme: run the Free Servers timers, or show the renew timer of a server.';

    public function __construct()
    {
        parent::__construct();
        try {
            Scheduler::attach();
        } catch (\Throwable) {
            // never break artisan
        }
    }

    public function handle(): int
    {
        $check = (string) ($this->option('check') ?? '');
        if ($check === '') {
            FreeServers::tick();
            $this->info('Free Servers timers ran once.');

            return self::SUCCESS;
        }

        $server = Server::query()->with(['allocation', 'node'])
            ->where('uuidShort', $check)->orWhere('uuid', $check)
            ->when(ctype_digit($check), fn ($q) => $q->orWhere('id', (int) $check))
            ->first();
        if ($server === null) {
            $this->error('Server not found.');

            return self::FAILURE;
        }

        $d = FreeServers::make()->diagnose($server);
        $this->line('');
        $this->line("  <options=bold>{$server->name}</> ({$server->uuidShort})");
        $this->line('  Free server       ' . ($d['free_server'] ? 'yes' : 'no (only free servers have a renew timer)'));
        $this->line('  Power state       ' . $d['state']);
        $this->line('  Renew every       ' . FreeServers::durationText((int) $d['renew_minutes']));
        $this->line('  Runs out at       ' . ($d['expires_at'] ?? '-'));
        $this->line('  When it runs out  ' . ($d['expire_action'] === 'suspend' ? 'stopped and suspended' : 'stopped, kept off until renewed'));
        $this->line('  Switched off at   ' . ($d['stopped_at'] ?? ($d['suspended_at'] ? $d['suspended_at'] . ' (suspended)' : '-')));
        $this->line('  Deleted at        ' . ($d['delete_at'] ?? '-'));
        $this->line('  Database          ' . ($d['migrated'] ? 'up to date' : '<fg=yellow>run "php artisan migrate --force" (stopped_at column missing)</>'));
        $this->line('  Last timer run    ' . ($d['last_tick'] ?? '<fg=yellow>never - is the panel cron (schedule:run) running?</>'));
        $this->line('');

        return self::SUCCESS;
    }
}
