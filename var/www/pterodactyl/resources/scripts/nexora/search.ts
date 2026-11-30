/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:639f37e2dd
 */
import { useEffect, useState } from 'react';

/* Server search shared by the top bar and the dashboard. */
let current = '';
const EVENT = 'nexora:search';

export const getSearch = () => current;

export function setSearch(value: string) {
    current = value;
    window.dispatchEvent(new Event(EVENT));
}

export function useSearch(): [string, (value: string) => void] {
    const [value, set] = useState(current);
    useEffect(() => {
        const on = () => set(current);
        window.addEventListener(EVENT, on);
        return () => window.removeEventListener(EVENT, on);
    }, []);
    return [value, setSearch];
}
