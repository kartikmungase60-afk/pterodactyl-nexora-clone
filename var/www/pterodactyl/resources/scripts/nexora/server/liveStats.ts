/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5f97719c45
 */
import { useEffect, useSyncExternalStore } from 'react';
import { backoff, getStats, getWebsocket } from '@/nexora/dashboard/api';

/*
 * Live server stats shared by the Overview page, the console and anything else:
 *  - one history per server kept in memory for 10 minutes, so the charts do not start
 *    empty every time you move between server pages,
 *  - fed by the Wings websocket "stats" event (about every second, like the panel),
 *  - while the server is offline (Wings sends no stats) a zero sample is added every
 *    2 seconds so the charts keep moving, and the state is re-checked over the API.
 */

export interface Sample {
    t: number;
    cpu: number;
    memory: number;
    disk: number;
    rx: number;
    tx: number;
}

export interface LiveSnapshot {
    samples: Sample[];
    state: string;
    cpu: number;
    memory: number;
    disk: number;
    rxRate: number;
    txRate: number;
    uptime: number;
    connected: boolean;
    failed: boolean;
    updated: number;
}

interface Entry {
    snap: LiveSnapshot;
    listeners: Set<() => void>;
    lastNet: { rx: number; tx: number; at: number } | null;
    feeds: number;
    stop: (() => void) | null;
}

/** A number the chart can draw: NaN / Infinity / negatives from a bad frame become 0. */
const finite = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
};

const KEEP_MS = 10 * 60_000;
const MAX_SAMPLES = 900;
const entries = new Map<string, Entry>();

const empty = (): LiveSnapshot => ({
    samples: [],
    state: '',
    cpu: 0,
    memory: 0,
    disk: 0,
    rxRate: 0,
    txRate: 0,
    uptime: 0,
    connected: false,
    failed: false,
    updated: 0,
});

function entry(id: string): Entry {
    let e = entries.get(id);
    if (!e) {
        e = { snap: empty(), listeners: new Set(), lastNet: null, feeds: 0, stop: null };
        entries.set(id, e);
    }
    return e;
}

function emit(e: Entry, patch: Partial<LiveSnapshot>) {
    e.snap = { ...e.snap, ...patch };
    e.listeners.forEach((l) => l());
}

function addSample(e: Entry, s: Omit<Sample, 't'>, t = Date.now()) {
    const samples = e.snap.samples.filter((x) => x.t > t - KEEP_MS);
    // Never two samples in the same 400ms (two sockets / poll overlap).
    const last = samples[samples.length - 1];
    if (last && t - last.t < 400) samples[samples.length - 1] = { t: last.t, ...s };
    else samples.push({ t, ...s });
    return samples.length > MAX_SAMPLES ? samples.slice(-MAX_SAMPLES) : samples;
}

/** Feeds one raw Wings "stats" payload (the console socket calls this too). */
export function pushWingsStats(id: string, raw: Record<string, any>) {
    const e = entry(id);
    const now = Date.now();
    if (e.lastNet && now - e.lastNet.at < 400) return;
    if (!raw || typeof raw !== 'object') return;
    const rx = finite(raw.network?.rx_bytes ?? raw.network_rx_bytes);
    const tx = finite(raw.network?.tx_bytes ?? raw.network_tx_bytes);
    let rxRate = 0;
    let txRate = 0;
    const prev = e.lastNet;
    if (prev && now > prev.at && now - prev.at < 15_000 && rx >= prev.rx && tx >= prev.tx) {
        const secs = (now - prev.at) / 1000;
        rxRate = (rx - prev.rx) / secs;
        txRate = (tx - prev.tx) / secs;
    }
    e.lastNet = { rx, tx, at: now };
    const cpu = finite(raw.cpu_absolute);
    const memory = finite(raw.memory_bytes);
    const disk = finite(raw.disk_bytes);
    emit(e, {
        samples: addSample(e, { cpu, memory, disk, rx: rxRate, tx: txRate }, now),
        state: raw.state ? String(raw.state) : e.snap.state,
        cpu,
        memory,
        disk,
        rxRate,
        txRate,
        uptime: finite(raw.uptime),
        failed: false,
        updated: now,
    });
}

export function setLiveState(id: string, state: string) {
    const e = entry(id);
    if (state && state !== e.snap.state) {
        if (state === 'offline') e.lastNet = null;
        emit(e, { state });
    }
}

export function setConnected(id: string, connected: boolean) {
    const e = entry(id);
    if (e.snap.connected !== connected) emit(e, { connected });
}

function startFeed(id: string): () => void {
    const e = entry(id);
    let closed = false;
    let ws: WebSocket | null = null;
    let retry = 0;
    let openedAt = 0;
    let reconnect: ReturnType<typeof setTimeout> | undefined;

    // API poll: first numbers fast, state while offline, and a fallback if the socket fails.
    const poll = async () => {
        try {
            const s = await getStats(id);
            if (closed) return;
            const quiet = Date.now() - e.snap.updated > 4000;
            if (quiet || !e.snap.samples.length) {
                pushWingsStats(id, {
                    cpu_absolute: s.cpu,
                    memory_bytes: s.memory,
                    disk_bytes: s.disk,
                    network: { rx_bytes: s.rx, tx_bytes: s.tx },
                    uptime: s.uptime,
                    state: s.state,
                });
            } else if (s.state) {
                setLiveState(id, s.state);
            }
        } catch {
            if (!closed && !e.snap.samples.length) emit(e, { failed: true });
        }
    };

    // Keeps the charts moving while Wings is silent (server offline / stopping).
    const ticker = setInterval(() => {
        if (closed || document.visibilityState !== 'visible') return;
        const silent = Date.now() - e.snap.updated;
        if (silent > 3500 && e.snap.state === 'offline') {
            emit(e, { samples: addSample(e, { cpu: 0, memory: 0, disk: e.snap.disk, rx: 0, tx: 0 }), cpu: 0, memory: 0, rxRate: 0, txRate: 0 });
        } else if (silent > 12_000) {
            poll();
        }
    }, 2000);
    const slowPoll = setInterval(() => {
        if (!closed && document.visibilityState === 'visible' && e.snap.state !== 'running') poll();
    }, 15_000);

    const connect = async () => {
        if (closed) return;
        let creds: { token: string; socket: string };
        try {
            creds = await getWebsocket(id);
        } catch {
            if (closed) return;
            reconnect = setTimeout(connect, backoff(retry++, 3000));
            return;
        }
        if (closed) return;
        // A hidden tab does not need a live feed: reconnect when it is visible again.
        if (document.visibilityState === 'hidden') {
            reconnect = setTimeout(connect, 5000);
            return;
        }
        const socket = new WebSocket(creds.socket);
        ws = socket;
        openedAt = 0;
        socket.onopen = () => {
            openedAt = Date.now();
            socket.send(JSON.stringify({ event: 'auth', args: [creds.token] }));
        };
        socket.onmessage = (m) => {
            let data: { event?: string; args?: unknown[] };
            try {
                data = JSON.parse(String(m.data));
            } catch {
                return;
            }
            const arg = data.args?.[0];
            if (data.event === 'auth success') {
                setConnected(id, true);
                socket.send(JSON.stringify({ event: 'send stats', args: [null] }));
            } else if (data.event === 'stats') {
                try {
                    pushWingsStats(id, typeof arg === 'string' ? JSON.parse(arg) : (arg as Record<string, any>));
                } catch {
                    // malformed frame
                }
            } else if (data.event === 'status') {
                setLiveState(id, String(arg ?? ''));
            } else if (data.event === 'token expiring') {
                getWebsocket(id, true)
                    .then(({ token }) => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify({ event: 'auth', args: [token] })))
                    .catch(() => undefined);
            } else if (data.event === 'token expired' || data.event === 'jwt error') {
                socket.close();
            }
        };
        socket.onclose = () => {
            if (ws === socket) ws = null;
            setConnected(id, false);
            if (closed) return;
            // Only a connection that stayed up for a while counts as healthy; one that is dropped
            // right after logging in must keep backing off, or it loops and floods the panel.
            retry = openedAt && Date.now() - openedAt > 15_000 ? 0 : retry + 1;
            reconnect = setTimeout(connect, backoff(retry - 1 < 0 ? 0 : retry - 1));
        };
    };

    poll();
    connect();

    return () => {
        closed = true;
        clearInterval(ticker);
        clearInterval(slowPoll);
        if (reconnect) clearTimeout(reconnect);
        ws?.close();
        setConnected(id, false);
    };
}

function subscribe(id: string, listener: () => void) {
    const e = entry(id);
    e.listeners.add(listener);
    return () => {
        e.listeners.delete(listener);
    };
}

/** Live stats for a server; the stats socket stays open while at least one component uses it. */
export function useLiveStats(id: string | null, connect = true): LiveSnapshot {
    useEffect(() => {
        if (!id || !connect) return;
        const e = entry(id);
        e.feeds++;
        if (!e.stop) e.stop = startFeed(id);
        return () => {
            e.feeds--;
            if (e.feeds <= 0 && e.stop) {
                // Small delay: navigating between server pages keeps the same socket.
                const stop = e.stop;
                setTimeout(() => {
                    if (e.feeds <= 0 && e.stop === stop) {
                        stop();
                        e.stop = null;
                    }
                }, 1500);
            }
        };
    }, [id, connect]);

    return useSyncExternalStore(
        (l) => (id ? subscribe(id, l) : () => undefined),
        () => (id ? entry(id).snap : EMPTY),
        () => (id ? entry(id).snap : EMPTY)
    );
}

const EMPTY = empty();
