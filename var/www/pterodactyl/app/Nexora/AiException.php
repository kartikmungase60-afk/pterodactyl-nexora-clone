<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5b6a31909b
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use RuntimeException;

/** An AI service call failed; the message is safe to show to administrators. */
final class AiException extends RuntimeException {}
