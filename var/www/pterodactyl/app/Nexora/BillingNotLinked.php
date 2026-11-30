<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:b5abe2c166
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use RuntimeException;

/** The billing system answered, but it has no service for this server. */
final class BillingNotLinked extends RuntimeException {}
