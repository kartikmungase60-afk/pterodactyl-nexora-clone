<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:aa5f4fafe4
 */

declare(strict_types=1);

namespace Pterodactyl\Jobs\Nexora;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Cache;

/**
 * System Status (Admin -> Overview): sent every 5 minutes by the cron. When the queue worker (pteroq)
 * runs it, it writes the time - so the overview can tell whether background jobs are processed.
 */
class QueueHeartbeat implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public int $tries = 1;

    public function handle(): void
    {
        Cache::forever('nexora:status:queue', time());
    }
}
