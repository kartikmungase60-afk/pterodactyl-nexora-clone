/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:79d5fe4e19
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { sendPower } from '@/nexora/dashboard/api';
import type { PowerSignal } from '@/nexora/dashboard/api';
import { askConfirm } from '@/nexora/dialog';

/** Sends a power signal and refreshes the server status. */
export default function usePower(id: string) {
    const queryClient = useQueryClient();
    const [pending, setPending] = useState<PowerSignal | null>(null);

    const power = (signal: PowerSignal) => {
        if (signal === 'kill') {
            void askConfirm({ title: 'Kill the server?', text: 'The process is stopped at once, unsaved data may be lost. Use Stop for a clean shutdown.', tone: 'danger', icon: 'skull', confirm: 'Kill' }).then(
                (ok) => {
                    if (ok) send(signal);
                },
            );
            return;
        }
        send(signal);
    };

    const send = (signal: PowerSignal) => {
        setPending(signal);
        sendPower(id, signal)
            .then(() => {
                queryClient.invalidateQueries({ queryKey: ['nexora', 'stats', id] });
                setTimeout(() => queryClient.invalidateQueries({ queryKey: ['nexora', 'stats', id] }), 2500);
            })
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setPending(null));
    };

    return { pending, power };
}
