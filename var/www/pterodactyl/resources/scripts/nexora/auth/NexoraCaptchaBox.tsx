/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:346bafad6e
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { xsrfToken } from '@/nexora/dashboard/api';

/*
 * 1.8.27: the Nexora "I am not a robot" box inside the Sign In and Sign Up forms (Addons -> Sign In Captcha).
 *
 * The same check as the Nexora Captcha page: a small proof of work in a Web Worker while the form is open, how the
 * visitor got to the box (real pointer / touch / keys, time, automation flags) and, when anything looks unusual,
 * a picture step ("select every circle"). A passed check gives a one-time token that the login / sign up request
 * sends along (nx-captcha-token); the server uses it up.
 */

export interface NexoraCaptchaHandle {
    reset: () => void;
}

type Phase = 'loading' | 'idle' | 'busy' | 'image' | 'done' | 'error' | 'blocked';

interface Challenge {
    id: string;
    salt: string;
    bits: number;
}

interface Answer {
    result: 'ok' | 'image' | 'wrong' | 'bot' | 'expired' | 'blocked' | 'slow' | 'error' | 'ready';
    token?: string;
    target?: string;
    image?: string;
    minutes?: number;
    id?: string;
    salt?: string;
    bits?: number;
}

/**
 * The first 32 bits of SHA-256 for an ASCII string. 1.8.30: a real, self-contained function: the worker is built from
 * its source (minifier safe, everything it needs is inside it) and the fallback calls it directly. The old fallback
 * used new Function(), which a Content-Security-Policy without 'unsafe-eval' blocks: the box then spun forever.
 */
function makeHash(): (s: string) => number {
    const K = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    const W = new Int32Array(64);
    return function (s: string): number {
        const l = s.length;
        const n = ((l + 8) >> 6) + 1;
        const m = new Int32Array(n * 16);
        for (let i = 0; i < l; i++) m[i >> 2] |= s.charCodeAt(i) << (24 - (i & 3) * 8);
        m[l >> 2] |= 0x80 << (24 - (l & 3) * 8);
        m[n * 16 - 1] = l * 8;
        let a0 = 0x6a09e667, a1 = 0xbb67ae85 | 0, a2 = 0x3c6ef372, a3 = 0xa54ff53a | 0, a4 = 0x510e527f, a5 = 0x9b05688c | 0, a6 = 0x1f83d9ab, a7 = 0x5be0cd19;
        for (let b = 0; b < n; b++) {
            for (let i = 0; i < 16; i++) W[i] = m[b * 16 + i];
            for (let i = 16; i < 64; i++) {
                const x = W[i - 15];
                const y = W[i - 2];
                W[i] = (W[i - 16] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ (x >>> 3)) + W[i - 7] + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ (y >>> 10))) | 0;
            }
            let a = a0, c1 = a1, c = a2, d = a3, e = a4, f = a5, g = a6, h = a7;
            for (let i = 0; i < 64; i++) {
                const t1 = (h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
                const t2 = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + ((a & c1) ^ (a & c) ^ (c1 & c))) | 0;
                h = g;
                g = f;
                f = e;
                e = (d + t1) | 0;
                d = c;
                c = c1;
                c1 = a;
                a = (t1 + t2) | 0;
            }
            a0 = (a0 + a) | 0;
            a1 = (a1 + c1) | 0;
            a2 = (a2 + c) | 0;
            a3 = (a3 + d) | 0;
            a4 = (a4 + e) | 0;
            a5 = (a5 + f) | 0;
            a6 = (a6 + g) | 0;
            a7 = (a7 + h) | 0;
        }
        return a0 >>> 0;
    };
}

const WORKER =
    'var h0of=(' +
    makeHash.toString() +
    ')();\nonmessage=function(ev){var s=ev.data.salt,bits=ev.data.bits,sh=32-bits,n=0;for(;;n++){if((h0of(s+n)>>>sh)===0){postMessage({done:true,nonce:String(n)});return;}}};';

/** Runs the proof of work; resolves with the nonce. */
function solve(ch: Challenge): { promise: Promise<string>; stop: () => void } {
    let stop = () => undefined as void;
    const promise = new Promise<string>((resolve) => {
        // No workers (or a CSP without blob: workers): the same work in small steps on the page.
        const fallback = () => {
            const h0of = makeHash();
            const sh = 32 - ch.bits;
            let n = 0;
            let alive = true;
            stop = () => {
                alive = false;
            };
            const step = () => {
                if (!alive) return;
                for (let i = 0; i < 4000; i++, n++) {
                    if (h0of(ch.salt + n) >>> sh === 0) return resolve(String(n));
                }
                setTimeout(step, 0);
            };
            step();
        };
        try {
            const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
            const w = new Worker(url);
            let done = false;
            stop = () => {
                done = true;
                w.terminate();
                URL.revokeObjectURL(url);
            };
            w.onmessage = (e: MessageEvent<{ done?: boolean; nonce?: string }>) => {
                if (e.data.done) {
                    stop();
                    resolve(String(e.data.nonce));
                }
            };
            w.onerror = (e) => {
                e.preventDefault();
                if (done) return;
                stop();
                fallback();
            };
            w.postMessage({ salt: ch.salt, bits: ch.bits });
        } catch {
            fallback();
        }
    });
    return { promise, stop: () => stop() };
}

/** How the visitor got to the box (same fields as the Nexora Captcha page). */
const sig = { mv: 0, tc: 0, kb: 0, t0: Date.now(), pts: [] as [number, number][] };
let listening = false;
function listen() {
    if (listening || typeof window === 'undefined') return;
    listening = true;
    const move = (e: PointerEvent | MouseEvent) => {
        sig.mv++;
        if (sig.pts.length < 40) sig.pts.push([e.clientX, e.clientY]);
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('mousemove', move, { passive: true });
    window.addEventListener('touchstart', () => (sig.tc = 1), { passive: true });
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Tab' || e.key === ' ' || e.key === 'Enter') sig.kb = 1;
    });
}
function straight(): number {
    const p = sig.pts;
    if (p.length < 8) return 0;
    const a = p[0];
    const b = p[p.length - 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 40) return 0;
    for (let i = 1; i < p.length - 1; i++) {
        const d = Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / len;
        if (d > 1.5) return 0;
    }
    return 1;
}
function signals(trusted: boolean) {
    const ua = navigator.userAgent || '';
    return {
        mv: sig.mv,
        tc: sig.tc,
        kb: sig.kb,
        tr: trusted ? 1 : 0,
        dt: Date.now() - sig.t0,
        wd: (navigator as Navigator & { webdriver?: boolean }).webdriver ? 1 : 0,
        // 1.8.30: only real headless browsers are a hard "bot"; 0 x 0 windows happen in in-app browsers (a hint only).
        hl: /HeadlessChrome|PhantomJS/.test(ua) ? 1 : 0,
        oz: (window.outerWidth === 0 && window.outerHeight === 0) || /Electron\//.test(ua) ? 1 : 0,
        lg: (navigator.languages || []).length,
        sw: (window.screen && screen.width) || 0,
        st: straight(),
    };
}

async function call(method: 'GET' | 'POST', url: string, body?: unknown): Promise<Answer> {
    try {
        const r = await fetch(url, {
            method,
            credentials: 'same-origin',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': xsrfToken() },
            body: body ? JSON.stringify(body) : undefined,
        });
        if (r.status === 419) return { result: 'expired' };
        if (r.status === 429) return { result: 'slow' };
        return (await r.json().catch(() => ({ result: 'error' }))) as Answer;
    } catch {
        return { result: 'error' };
    }
}

const SHAPES: Record<string, string> = {
    circle: '<circle cx="12" cy="12" r="8"/>',
    square: '<rect x="4.5" y="4.5" width="15" height="15" rx="1.5"/>',
    triangle: '<path d="M12 4 20.5 19h-17z"/>',
    star: '<path d="m12 3.6 2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.5l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z"/>',
};

/** Tokens live 10 minutes on the server: a little earlier the box asks again. */
const TOKEN_LIFE = 9 * 60 * 1000;

export const nexoraCaptchaEnabled = () => Boolean(getNexoraConfig().auth.formCaptcha);

const NexoraCaptchaBox = forwardRef<NexoraCaptchaHandle, { onToken: (token: string) => void }>(({ onToken }, ref) => {
    const [phase, setPhase] = useState<Phase>('loading');
    const [message, setMessage] = useState('');
    const [image, setImage] = useState<{ target: string; url: string } | null>(null);
    const [picked, setPicked] = useState<number[]>([]);
    const ch = useRef<Challenge | null>(null);
    const nonce = useRef<Promise<string> | null>(null);
    const stopPow = useRef<() => void>(() => undefined);
    const expiry = useRef<number>(0);
    const cb = useRef(onToken);
    cb.current = onToken;
    const brand = getNexoraConfig().name || 'Nexora';

    const start = useCallback(async (keep?: string) => {
        stopPow.current();
        window.clearTimeout(expiry.current);
        cb.current('');
        setImage(null);
        setPicked([]);
        setPhase('loading');
        const r = await call('GET', '/nexora-captcha/challenge');
        if (r.result === 'blocked') {
            setMessage(`Too many failed checks. Try again in ${r.minutes ?? 5} min.`);
            setPhase('blocked');
            return;
        }
        if (r.result !== 'ready' || !r.id || !r.salt || !r.bits) {
            setMessage('The check could not be loaded. Try again.');
            setPhase('error');
            return;
        }
        ch.current = { id: r.id, salt: r.salt, bits: r.bits };
        const job = solve(ch.current);
        stopPow.current = job.stop;
        nonce.current = job.promise;
        // 1.8.30: the reason for the new check stays visible ("expired", "failed") instead of vanishing at once.
        setMessage(keep ?? '');
        setPhase('idle');
    }, []);

    useEffect(() => {
        listen();
        void start();
        return () => {
            stopPow.current();
            window.clearTimeout(expiry.current);
        };
    }, [start]);

    useImperativeHandle(ref, () => ({ reset: () => void start() }), [start]);

    const handle = (r: Answer) => {
        if (r.result === 'ok' && r.token) {
            setPhase('done');
            setMessage('');
            setImage(null);
            cb.current(r.token);
            expiry.current = window.setTimeout(() => void start(), TOKEN_LIFE);
            return;
        }
        if ((r.result === 'image' || r.result === 'wrong') && r.target && r.image) {
            setImage({ target: r.target, url: r.image });
            setPicked([]);
            setPhase('image');
            setMessage(r.result === 'wrong' ? 'That was not right. Try this one.' : '');
            return;
        }
        if (r.result === 'blocked') {
            setMessage(`Too many failed checks. Try again in ${r.minutes ?? 5} min.`);
            setPhase('blocked');
            return;
        }
        if (r.result === 'bot') {
            void start('The check failed. Tick the box again.');
            return;
        }
        if (r.result === 'slow') {
            setMessage('Too many attempts. Wait a moment and try again.');
            setPhase('error');
            return;
        }
        // expired / error: a new check.
        void start(r.result === 'expired' ? 'The check expired. Tick the box again.' : 'No connection. Try again.');
    };

    const tick = async (trusted: boolean) => {
        if (phase !== 'idle' || !ch.current || !nonce.current) return;
        setPhase('busy');
        const n = await nonce.current;
        handle(await call('POST', '/nexora-captcha/verify', { for: 'form', id: ch.current.id, nonce: n, s: signals(trusted), website: '' }));
    };

    const sendTiles = async () => {
        if (!ch.current || !picked.length) return;
        setPhase('busy');
        handle(await call('POST', '/nexora-captcha/verify', { for: 'form', id: ch.current.id, tiles: picked }));
    };
    const another = async () => {
        if (!ch.current) return;
        setPhase('busy');
        handle(await call('POST', '/nexora-captcha/verify', { for: 'form', id: ch.current.id, another: 1 }));
    };

    const checked = phase === 'done';
    const working = phase === 'busy' || phase === 'loading';

    return (
        <div className={'nx-ncap'} data-phase={phase}>
            <div className={'nx-ncap-box'}>
                <button
                    type={'button'}
                    className={'nx-ncap-check'}
                    role={'checkbox'}
                    aria-checked={checked}
                    aria-label={"I'm not a robot"}
                    disabled={phase !== 'idle'}
                    onClick={(e) => void tick(e.isTrusted)}
                >
                    {working ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : checked ? <Fa icon={'check'} /> : null}
                </button>
                <span className={'nx-ncap-text'}>
                    <b>{checked ? 'Verified' : "I'm not a robot"}</b>
                    {message ? <small className={'is-msg'}>{message}</small> : <small>{phase === 'image' ? 'One more step below' : checked ? 'You can continue' : 'Tick the box to continue'}</small>}
                </span>
                <span className={'nx-ncap-brand'} title={`Protected by ${brand}`}>
                    <Fa icon={'shield-halved'} />
                    <small>{brand}</small>
                </span>
                {(phase === 'error' || phase === 'blocked') && (
                    <button type={'button'} className={'nx-ncap-retry'} onClick={() => void start()} aria-label={'Try again'} title={'Try again'}>
                        <Fa icon={'rotate-right'} />
                    </button>
                )}
            </div>

            {image && phase !== 'done' && (
                <div className={'nx-ncap-img'}>
                    <div className={'nx-ncap-img-head'}>
                        <svg viewBox={'0 0 24 24'} aria-hidden dangerouslySetInnerHTML={{ __html: SHAPES[image.target] ?? '' }} />
                        <span>
                            <b>Select every {image.target}</b>
                            <small>Click all squares with the shape, then Verify.</small>
                        </span>
                    </div>
                    <div className={'nx-ncap-grid'} style={{ backgroundImage: `url("${image.url}")` }}>
                        {Array.from({ length: 9 }, (_, i) => (
                            <button
                                key={i}
                                type={'button'}
                                aria-label={`Square ${i + 1}`}
                                aria-pressed={picked.includes(i)}
                                disabled={phase === 'busy'}
                                onClick={() => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))}
                            />
                        ))}
                    </div>
                    <div className={'nx-ncap-img-foot'}>
                        <button type={'button'} className={'nx-ncap-btn'} onClick={() => void another()} disabled={phase === 'busy'}>
                            <Fa icon={'rotate-right'} /> New picture
                        </button>
                        <button type={'button'} className={'nx-ncap-btn is-pri'} onClick={() => void sendTiles()} disabled={phase === 'busy' || picked.length === 0}>
                            Verify
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
});
NexoraCaptchaBox.displayName = 'NexoraCaptchaBox';

export default NexoraCaptchaBox;
