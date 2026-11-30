<?php
/* nxw:NXW-DF8D8908298B */

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:15fef30d8d
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use RuntimeException;

/** A Proxmox call failed; the message is safe to show to administrators (and to owners for power actions). */
final class ProxmoxException extends RuntimeException {}
