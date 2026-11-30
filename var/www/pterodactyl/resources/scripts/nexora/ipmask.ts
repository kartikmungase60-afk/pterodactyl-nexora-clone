/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:98ec345f24
 */
import { getNexoraConfig } from '@/nexora/config';

/*
 * 1.8.33: Hide IP addresses for the demo account (Admin → Users → Demo Account).
 *
 * The panel's answers are masked on the server (DemoGuard.php). The console comes straight from Wings over its
 * websocket, so its messages are masked here, before the console (Nexora's or the panel's own) reads them.
 */

export const V4 = '•••.•••.•••.•••';
export const V6 = '••••:••••::••••';

const OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const IPV4 = new RegExp(`(?<![\\w.])${OCTET}\\.${OCTET}\\.${OCTET}\\.${OCTET}(?![\\w]|\\.\\d)`, 'g');
const IPV6 = /(?<![\w:.])(?:[0-9A-Fa-f]{0,4}:){2,7}[0-9A-Fa-f]{0,4}(?:%[\w.]+)?(?![\w:])/g;

/** A rough IPv6 check: 3-8 groups of 1-4 hex digits, at most one "::". */
function isIpv6(text: string): boolean {
    const s = text.replace(/%[\w.]+$/, '');
    if (!/[0-9A-Fa-f]/.test(s) || (s.match(/::/g)?.length ?? 0) > 1) return false;
    const groups = s.split(':');
    if (groups.length < 3 || groups.length > 8) return false;
    if (!s.includes('::') && groups.length !== 8) return false;
    return groups.every((g) => g === '' || /^[0-9A-Fa-f]{1,4}$/.test(g));
}

export function maskIps(text: string): string {
    if (!text || (!text.includes('.') && !text.includes(':'))) return text;
    let out = text.replace(IPV4, V4);
    if ((out.match(/:/g)?.length ?? 0) >= 2) {
        out = out.replace(IPV6, (m) => (isIpv6(m) ? V6 : m)).replace(new RegExp(`::ffff:${V4.replace(/\./g, '\\.')}`, 'gi'), V4);
    }
    return out;
}

export const hidesIps = (): boolean => Boolean(getNexoraConfig().hideIps);

let installed = false;

/** Messages of every websocket of the page arrive masked (only for the demo account with "Hide IP addresses"). */
export function installSocketMask(): void {
    if (installed || typeof window === 'undefined' || !hidesIps() || typeof window.WebSocket !== 'function') return;
    installed = true;
    const Native = window.WebSocket;

    const masked = (e: MessageEvent): MessageEvent =>
        typeof e.data === 'string' ? new MessageEvent('message', { data: maskIps(e.data), origin: e.origin, lastEventId: e.lastEventId }) : e;

    type Listener = EventListenerOrEventListenerObject;
    const call = (fn: Listener, self: WebSocket, ev: Event) => (typeof fn === 'function' ? fn.call(self, ev) : fn.handleEvent(ev));

    class MaskedWebSocket extends Native {
        nxOnMessage: ((this: WebSocket, ev: MessageEvent) => unknown) | null = null;
        private nxWrapped = new Map<Listener, EventListener>();

        constructor(url: string | URL, protocols?: string | string[]) {
            super(url, protocols);
            super.addEventListener('message', (e) => {
                if (this.nxOnMessage) this.nxOnMessage.call(this, masked(e as MessageEvent));
            });
        }

        override addEventListener(type: string, listener: Listener | null, options?: boolean | AddEventListenerOptions): void {
            if (type !== 'message' || !listener) {
                super.addEventListener(type, listener as Listener, options);
                return;
            }
            let wrapped = this.nxWrapped.get(listener);
            if (!wrapped) {
                wrapped = (ev: Event) => call(listener, this, masked(ev as MessageEvent));
                this.nxWrapped.set(listener, wrapped);
            }
            super.addEventListener(type, wrapped, options);
        }

        override removeEventListener(type: string, listener: Listener | null, options?: boolean | EventListenerOptions): void {
            const wrapped = type === 'message' && listener ? this.nxWrapped.get(listener) : undefined;
            super.removeEventListener(type, (wrapped ?? listener) as Listener, options);
        }
    }

    // `onmessage` is an accessor of WebSocket.prototype: the masked one goes on this prototype.
    Object.defineProperty(MaskedWebSocket.prototype, 'onmessage', {
        configurable: true,
        get(this: MaskedWebSocket) {
            return this.nxOnMessage;
        },
        set(this: MaskedWebSocket, fn: unknown) {
            this.nxOnMessage = typeof fn === 'function' ? (fn as (this: WebSocket, ev: MessageEvent) => unknown) : null;
        },
    });

    try {
        window.WebSocket = MaskedWebSocket as typeof WebSocket;
    } catch {
        installed = false;
    }
}
