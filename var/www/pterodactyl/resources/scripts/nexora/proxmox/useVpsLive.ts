/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:4da97f376c
 */
import { useEffect, useRef, useState } from 'react';
import type { Sample } from '@/nexora/server/liveStats';
import { getVpsStatus } from '@/nexora/proxmox/api';
import type { VpsStats } from '@/nexora/proxmox/api';

/*
 * Live state of a VPS: Proxmox is asked every few seconds (it has no push channel like Wings).
 * The counters Proxmox sends (network and disk bytes since boot) become rates per second here.
 *
 *   samples    CPU % (cpu), memory bytes (memory), network in/out bytes/s (rx / tx)
 *   io         disk read / write bytes/s, in the rx / tx slots so the same chart can draw them
 */

export interface VpsLiveState {
    stats: VpsStats | null;
    samples: Sample[];
    io: Sample[];
    rxRate: number;
    txRate: number;
    readRate: number;
    writeRate: number;
    error: string;
}

const KEEP_MS = 10 * 60 * 1000;

export function useVpsLive(id: string, enabled: boolean, every = 3000): VpsLiveState & { refresh: () => void } {
    const [state, setState] = useState<VpsLiveState>({ stats: null, samples: [], io: [], rxRate: 0, txRate: 0, readRate: 0, writeRate: 0, error: '' });
    const last = useRef<{ t: number; s: VpsStats } | null>(null);
    const tick = useRef<() => void>(() => undefined);

    useEffect(() => {
        if (!enabled) return;
        let dead = false;
        let timer = 0;

        const poll = async () => {
            window.clearTimeout(timer);
            try {
                const s = await getVpsStatus(id);
                if (dead) return;
                const now = Date.now();
                const prev = last.current;
                const dt = prev ? Math.max(0.5, (now - prev.t) / 1000) : 0;
                // Counters restart from 0 after a reboot: never show a negative rate.
                const diff = (a: number | null, b: number | null | undefined) => (prev && a !== null && b !== null && b !== undefined && a >= b ? (a - b) / dt : 0);
                const rx = diff(s.netin, prev?.s.netin);
                const tx = diff(s.netout, prev?.s.netout);
                const rd = diff(s.diskread, prev?.s.diskread);
                const wr = diff(s.diskwrite, prev?.s.diskwrite);
                last.current = { t: now, s };
                const running = s.state === 'running';
                setState((old) => {
                    const from = now - KEEP_MS;
                    const sample: Sample = { t: now, cpu: running ? s.cpu : 0, memory: running ? s.memory : 0, disk: s.disk, rx, tx };
                    const io: Sample = { t: now, cpu: 0, memory: 0, disk: 0, rx: rd, tx: wr };
                    return {
                        stats: s,
                        samples: [...old.samples.filter((p) => p.t >= from), sample],
                        io: [...old.io.filter((p) => p.t >= from), io],
                        rxRate: rx,
                        txRate: tx,
                        readRate: rd,
                        writeRate: wr,
                        error: '',
                    };
                });
            } catch (e) {
                if (!dead) setState((old) => ({ ...old, error: (e as Error).message }));
            }
            if (!dead) timer = window.setTimeout(poll, document.hidden ? every * 4 : every);
        };
        tick.current = () => void poll();
        poll();
        return () => {
            dead = true;
            window.clearTimeout(timer);
        };
    }, [id, enabled, every]);

    return { ...state, refresh: () => tick.current() };
}
