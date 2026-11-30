/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:fbbcf9cb7c
 */
import { t } from '@/nexora/i18n';

type Key = Parameters<typeof t>[0];

/** An admin-set text from the Theme Editor; translated while it is still the default. */
export function authText(value: string | undefined, englishDefault: string, key: Key): string {
    if (value === undefined || value.trim() === '' || value === englishDefault) return t(key);
    return value;
}
