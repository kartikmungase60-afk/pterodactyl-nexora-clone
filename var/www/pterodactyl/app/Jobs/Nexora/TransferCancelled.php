<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5358393c7a
 */

declare(strict_types=1);

namespace Pterodactyl\Jobs\Nexora;

use RuntimeException;

/** Thrown inside a Server Transfer when the user pressed Cancel. */
class TransferCancelled extends RuntimeException
{
}
