/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d6a07b5b19
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { backoff, getWebsocket } from '@/nexora/dashboard/api';
import type { Level, Segment } from '@/nexora/server/ansi';
import { levelOf, parseAnsi, plainText } from '@/nexora/server/ansi';
import { getNexoraConfig } from '@/nexora/config';

export type LineKind = 'output' | 'daemon' | 'install' | 'command';

export interface ConsoleLine {
    id: number;
    kind: LineKind;
    segments: Segment[];
    text: string;
    level: Level;
    /** When the line arrived (ms). */
    at: number;
}

export interface LiveStats {
    cpu: number;
    memory: number;
    disk: number;
    rx: number;
    tx: number;
    uptime: number;
    rxRate: number;
    txRate: number;
}

export type SocketStatus = 'connecting' | 'connected' | 'reconnecting' | 'error';

/** Theme Editor → Console → Lines Kept. */
const maxLines = () => Math.max(300, Math.min(5000, getNexoraConfig().console?.look?.maxLines ?? 1500));

/**
 * Theme Editor → Server Pages → Console Prompt: replaces the daemon's "container@pterodactyl~"
 * and "[Pterodactyl Daemon]:" with the host's own name and colours.
 */
function brand(segments: Segment[]): Segment[] {
    const prompt = getNexoraConfig().console?.prompt;
    if (!prompt) return segments;
    return segments.map((seg) => {
        if (seg.text.includes('container@pterodactyl~')) {
            return {
                ...seg,
                text: seg.text.replace('container@pterodactyl~', `${prompt.user}@${prompt.host}~`),
                fg: prompt.color || seg.fg,
                bold: true,
            };
        }
        if (seg.text.includes('[Pterodactyl Daemon]:')) {
            return {
                ...seg,
                text: seg.text.replace('[Pterodactyl Daemon]:', `[${prompt.daemon}]:`),
                fg: prompt.daemonColor || seg.fg,
                bg: undefined,
                bold: true,
            };
        }
        return seg;
    });
}

/**
 * Connects to the server's Wings websocket (the same protocol the panel console uses):
 * authenticates with a token from the client API, renews it before it expires and
 * reconnects with a back-off when the connection drops.
 */
export default function useConsoleSocket(id: string) {
    const [status, setStatus] = useState<SocketStatus>('connecting');
    const [error, setError] = useState('');
    const [state, setState] = useState<string>('');
    // Stats come from the shared live stats store (liveStats.ts); kept for compatibility.
    const stats = null as LiveStats | null;
    const [lines, setLines] = useState<ConsoleLine[]>([]);

    const socket = useRef<WebSocket | null>(null);
    const pending = useRef<ConsoleLine[]>([]);
    const frame = useRef(0);
    const nextId = useRef(1);

    const flush = useCallback(() => {
        frame.current = 0;
        const add = pending.current;
        pending.current = [];
        if (add.length) setLines((old) => [...old, ...add].slice(-maxLines()));
    }, []);

    const append = useCallback(
        (raw: string, kind: LineKind) => {
            const at = Date.now();
            for (const part of String(raw).split('\n')) {
                const segments = brand(parseAnsi(part));
                const text = plainText(segments);
                if (kind === 'output' && text.trim() === '' && segments.length === 0) continue;
                pending.current.push({ id: nextId.current++, kind, segments, text, level: kind === 'command' ? 'info' : levelOf(text), at });
            }
            if (!frame.current) frame.current = window.requestAnimationFrame(flush);
        },
        [flush]
    );

    useEffect(() => {
        let closed = false;
        let retry = 0;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const auth = async (ws: WebSocket) => {
            const { token } = await getWebsocket(id, true);
            if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ event: 'auth', args: [token] }));
        };

        const connect = async () => {
            if (closed) return;
            setStatus(retry === 0 ? 'connecting' : 'reconnecting');
            let creds: { token: string; socket: string };
            try {
                creds = await getWebsocket(id);
            } catch (e) {
                if (closed) return;
                setStatus('error');
                setError(e instanceof Error ? e.message : 'Could not connect to the console.');
                timer = setTimeout(connect, backoff(retry++, 2000));
                return;
            }
            if (closed) return;

            const ws = new WebSocket(creds.socket);
            socket.current = ws;

            let openedAt = 0;
            ws.onopen = () => {
                openedAt = Date.now();
                ws.send(JSON.stringify({ event: 'auth', args: [creds.token] }));
            };

            ws.onmessage = (message) => {
                let data: { event?: string; args?: unknown[] };
                try {
                    data = JSON.parse(String(message.data));
                } catch {
                    return;
                }
                const arg = data.args?.[0];
                switch (data.event) {
                    case 'auth success':
                        setStatus('connected');
                        setError('');
                        setLines([]);
                        ws.send(JSON.stringify({ event: 'send logs', args: [null] }));
                        break;
                    case 'console output':
                    case 'transfer logs':
                        append(String(arg ?? ''), 'output');
                        break;
                    case 'install output':
                        append(String(arg ?? ''), 'install');
                        break;
                    case 'daemon message':
                    case 'transfer status':
                        append(String(arg ?? ''), 'daemon');
                        break;
                    case 'daemon error':
                        append(`Error: ${String(arg ?? '')}`, 'daemon');
                        break;
                    case 'status':
                        setState(String(arg ?? ''));
                        break;
                    case 'token expiring':
                        auth(ws).catch(() => undefined);
                        break;
                    case 'token expired':
                    case 'jwt error':
                        ws.close();
                        break;
                }
            };

            ws.onclose = () => {
                if (socket.current === ws) socket.current = null;
                if (closed) return;
                setStatus('reconnecting');
                // Only a connection that stayed up for a while is healthy; otherwise keep backing off.
                retry = openedAt && Date.now() - openedAt > 15_000 ? 0 : retry + 1;
                timer = setTimeout(connect, backoff(Math.max(0, retry - 1)));
            };
            ws.onerror = () => {
                setError('The connection to the server node failed.');
            };
        };

        setLines([]);
        setState('');
        connect();

        return () => {
            closed = true;
            if (timer) clearTimeout(timer);
            if (frame.current) window.cancelAnimationFrame(frame.current);
            socket.current?.close();
            socket.current = null;
        };
    }, [id, append]);

    const sendCommand = useCallback(
        (command: string) => {
            const ws = socket.current;
            if (!ws || ws.readyState !== WebSocket.OPEN) return false;
            ws.send(JSON.stringify({ event: 'send command', args: [command] }));
            append(command, 'command');
            return true;
        },
        [append]
    );

    const clear = useCallback(() => setLines([]), []);

    return { status, error, state, stats, lines, sendCommand, clear };
}
