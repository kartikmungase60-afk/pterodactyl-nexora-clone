/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:efd55a6118
 */
import type { CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import http from '@/api/http';
import { getNexoraConfig } from '@/nexora/config';

/** Background style for a server card: the image uploaded for the server's egg, if any. */
export function useNexoraCardStyle(identifier: string): CSSProperties | undefined {
    const { layout } = getNexoraConfig();

    const { data } = useQuery({
        queryKey: ['nexora', 'server-images'],
        queryFn: async () => (await http.get<Record<string, string>>('/nexora/api/server-images')).data,
        enabled: layout.cardImages,
        staleTime: 5 * 60 * 1000,
    });

    const url = data?.[identifier];
    if (!url) {
        return undefined;
    }

    const left = 100 - layout.cardImageOpacity;
    const right = Math.max(left - 35, 0);

    return {
        backgroundImage: `linear-gradient(90deg, color-mix(in oklab, var(--card) ${left}%, transparent), color-mix(in oklab, var(--card) ${right}%, transparent)), url("${url}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
    };
}
