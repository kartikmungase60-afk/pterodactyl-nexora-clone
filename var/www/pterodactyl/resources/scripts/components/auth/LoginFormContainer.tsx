/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:9e083168f3
 */
import React, { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import Form from '@/components/form/Form';
import NexoraLogo from '@/nexora/NexoraLogo';
import Credits from '@/nexora/Credits';
import { AuthAdSlot } from '@/nexora/AdSlot';
import { LanguageMenu, ModeToggle } from '@/nexora/Switchers';
import { getNexoraConfig } from '@/nexora/config';
import { useLang } from '@/nexora/i18n';
import Fa from '@/nexora/Fa';

const YT_ORIGIN = 'https://www.youtube-nocookie.com';

/** True while the media query matches (follows rotation and window resizing). */
function useMediaQuery(query: string): boolean {
    const get = () => {
        try {
            return typeof window !== 'undefined' && window.matchMedia(query).matches;
        } catch {
            return false;
        }
    };
    const [matches, setMatches] = useState(get);
    useEffect(() => {
        let mq: MediaQueryList;
        try {
            mq = window.matchMedia(query);
        } catch {
            return;
        }
        const on = () => setMatches(mq.matches);
        on();
        mq.addEventListener?.('change', on);
        return () => mq.removeEventListener?.('change', on);
    }, [query]);
    return matches;
}

/**
 * YouTube embed that only shows the picture: muted, no controls, no keyboard, no captions, looping.
 * enablejsapi lets the page see when the video really plays (see watchYoutube).
 */
export function youtubeEmbedUrl(id: string, start = 0): string {
    // 1.8.14: only a real YouTube video id is put into the address.
    id = /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : '';
    const q = new URLSearchParams({
        autoplay: '1',
        mute: '1',
        loop: '1',
        playlist: id,
        controls: '0',
        disablekb: '1',
        fs: '0',
        iv_load_policy: '3',
        cc_load_policy: '0',
        modestbranding: '1',
        playsinline: '1',
        rel: '0',
        enablejsapi: '1',
    });
    if (typeof window !== 'undefined') {
        q.set('origin', window.location.origin);
        q.set('widget_referrer', window.location.origin);
    }
    if (start > 0) q.set('start', String(Math.floor(start)));
    return `${YT_ORIGIN}/embed/${encodeURIComponent(id)}?${q.toString()}`;
}

/**
 * Talks to the YouTube player (its postMessage API, no extra script).
 *
 * 1.68.5: the video is only ever visible while YouTube reports that it really plays. Whenever the player
 * stops showing moving pictures (paused, buffering for a while, not started, ended, tab in the background)
 * `onStop` hides it again at once and the player is told to play, so YouTube's big play button, replay
 * button and spinner are never seen. The loop is done here too: shortly before the end it jumps back to
 * the start itself, so the player never reaches its end screen.
 */
function watchYoutube(frame: HTMLIFrameElement, start: number, onPlay: () => void, onStop: () => void): () => void {
    let heard = false;
    let playing = false;
    let looping = false;
    let buffering = 0;
    const send = (data: Record<string, unknown>) => {
        try {
            frame.contentWindow?.postMessage(JSON.stringify({ id: 'nx-auth', channel: 'widget', ...data }), YT_ORIGIN);
        } catch {
            // The player is gone (page change).
        }
    };
    const play = () => send({ event: 'command', func: 'playVideo', args: [] });
    const restart = () => {
        send({ event: 'command', func: 'seekTo', args: [start, true] });
        play();
    };
    const stopped = () => {
        playing = false;
        onStop();
    };
    const onMessage = (e: MessageEvent) => {
        if (e.source !== frame.contentWindow || typeof e.data !== 'string') return;
        let msg: { event?: string; info?: unknown };
        try {
            msg = JSON.parse(e.data);
        } catch {
            return;
        }
        if (!heard) {
            heard = true;
            send({ event: 'command', func: 'addEventListener', args: ['onStateChange'] });
        }
        if (msg.event !== 'onStateChange' && msg.event !== 'infoDelivery') return;
        const info = msg.info as { playerState?: number; currentTime?: number; duration?: number } | number | null | undefined;

        // Jump back a moment before the end (the end screen and replay button never appear).
        if (info && typeof info === 'object' && typeof info.currentTime === 'number' && typeof info.duration === 'number' && info.duration > 2) {
            if (info.currentTime >= info.duration - 0.7) {
                if (!looping) {
                    looping = true;
                    restart();
                }
            } else if (info.currentTime < info.duration - 2) {
                looping = false;
            }
        }

        const state = typeof info === 'number' ? info : info && typeof info === 'object' ? info.playerState : undefined;
        if (state === undefined) return;
        if (state === 3) {
            // Buffering: a short hiccup is fine, a longer one would show YouTube's spinner.
            if (!buffering) buffering = window.setTimeout(stopped, 800);
            return;
        }
        window.clearTimeout(buffering);
        buffering = 0;
        if (state === 1) {
            playing = true;
            onPlay();
            return;
        }
        // 0 ended, 2 paused, 5 cued, -1 not started: hide, and make it play again.
        stopped();
        if (state === 0) restart();
        else play();
    };
    window.addEventListener('message', onMessage);
    // The player only answers after "listening"; ask until it does.
    const ping = window.setInterval(() => (heard ? window.clearInterval(ping) : send({ event: 'listening' })), 250);
    const stop = window.setTimeout(() => window.clearInterval(ping), 15000);
    // Browsers sometimes hold the autoplay back: keep asking the player to play until it does.
    let nudges = 0;
    const nudge = window.setInterval(() => {
        if (playing) return;
        if (++nudges > 20) {
            window.clearInterval(nudge);
            return;
        }
        if (heard) play();
    }, 1500);
    return () => {
        window.removeEventListener('message', onMessage);
        window.clearInterval(ping);
        window.clearInterval(nudge);
        window.clearTimeout(stop);
        window.clearTimeout(buffering);
    };
}

/**
 * Background video of the sign in pages. Sits inside the image area (so overlay, blur, mask and layouts
 * stay the same); until it plays the Background Image shows. Not clickable, hidden from screen readers.
 *
 * It fades in only while YouTube reports that it plays (never the poster, the big play button or the
 * title) and goes back to the Background Image the moment it does not. If the player never answers
 * (blocked API), the Background Image simply stays: a video that may show a play button never does.
 */
function AuthVideo({ id, start, zoom, mobile }: { id: string; start: number; zoom: number; mobile: boolean }) {
    const [ready, setReady] = useState(false);
    const frame = useRef<HTMLIFrameElement>(null);

    useEffect(() => {
        setReady(false);
        const el = frame.current;
        if (!el) return;
        let delay = 0;
        const show = () => {
            if (delay) return;
            // A short moment more: YouTube may show its title for the first frames.
            delay = window.setTimeout(() => setReady(true), 350);
        };
        const hide = () => {
            window.clearTimeout(delay);
            delay = 0;
            setReady(false);
        };
        const unwatch = watchYoutube(el, start, show, hide);
        return () => {
            unwatch();
            window.clearTimeout(delay);
        };
    }, [id, start]);

    return (
        <div className={'nx-auth-video'} data-ready={ready ? '' : undefined} data-mobile={mobile ? '' : undefined} style={{ '--nx-auth-zoom': String(zoom / 100) } as CSSProperties} aria-hidden>
            <iframe
                ref={frame}
                key={`${id}:${start}`}
                src={youtubeEmbedUrl(id, start)}
                title={'Background video'}
                tabIndex={-1}
                loading={'eager'}
                allow={'autoplay; encrypted-media'}
                referrerPolicy={'strict-origin-when-cross-origin'}
            />
        </div>
    );
}

interface Props {
    form: { handleSubmit: () => unknown };
    title?: string;
    subtitle?: string;
    className?: string;
    children: React.ReactNode;
}

/**
 * Nexora sign in / sign up / password pages: form panel + big background image
 * (Theme Editor → Sign In / Sign Up). Also used by the panel's own password and 2FA pages.
 */
export default function LoginFormContainer({ form, title, subtitle, children }: Props) {
    const { auth, topbar } = getNexoraConfig();
    useLang();
    // 1.8.14: on phones without "Video on Phones" the YouTube player is not loaded at all (it was only hidden
    // with CSS, so phones still downloaded the whole player and the video).
    const smallScreen = useMediaQuery('(max-width: 760px)');

    const layout = auth.layout ?? 'split';
    const background = auth.background ?? 'image';
    const media = layout !== 'minimal' && background !== 'none';
    const switchers = auth.switchers !== false && Boolean(topbar?.languages || topbar?.modes);

    const num = (v: number | undefined, def: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(v) ? (v as number) : def));
    const glowOn = auth.glow !== false;

    const style = {
        '--nx-auth-radius': `${num(auth.radius, 24, 0, 48)}px`,
        '--nx-auth-gap': `${num(auth.gap, 16, 0, 48)}px`,
        '--nx-auth-form-w': `${num(auth.formWidth, 448, 340, 560)}px`,
        '--nx-auth-glow-size': String(num(auth.glowSize, 75, 30, 150)),
        '--nx-auth-glow-op': String(num(auth.glowStrength, 60, 5, 100)),
        ...(auth.glowColor ? { '--nx-auth-glow': auth.glowColor } : {}),
        // The video shows the Background Image while it loads (and on phones without the video).
        '--nx-auth-img': (background === 'image' || background === 'video') && auth.image ? `url("${auth.image}")` : 'none',
        '--nx-auth-overlay': String(Math.min(90, Math.max(0, auth.overlay ?? 35)) / 100),
        '--nx-auth-blur': `${Math.min(20, Math.max(0, auth.blur ?? 0))}px`,
        '--nx-auth-logo': `${num(auth.logoSize, 48, 28, 96)}px`,
        '--nx-auth-title': `${num(auth.titleSize, 32, 22, 44)}px`,
        '--nx-auth-field-r': `${num(auth.fieldRadius, 14, 0, 26)}px`,
    } as CSSProperties;

    // 1.8.7: extras on the image side (layouts with the image beside the form).
    const besideForm = !['center', 'glass', 'banner', 'minimal'].includes(layout);
    const features = auth.features ?? [];
    const stats = auth.stats ?? [];
    const showCopy = besideForm && Boolean(auth.headline || auth.tagline || features.length || stats.length || auth.quote);

    return (
        <div
            className={'nx-auth'}
            data-layout={layout}
            data-bg={background}
            data-form={auth.formStyle ?? 'clean'}
            data-glow={glowOn ? auth.glowPosition ?? 'auto' : undefined}
            data-glow-anim={glowOn && auth.glowAnimate ? '' : undefined}
            data-cardglow={glowOn && auth.cardGlow ? '' : undefined}
            data-btnglow={glowOn && auth.buttonGlow !== false ? '' : undefined}
            data-input={auth.inputStyle ?? 'soft'}
            data-button={auth.buttonStyle ?? 'solid'}
            data-align={auth.align ?? 'left'}
            style={style}
        >
            {media && (
                <div className={'nx-auth-media'}>
                    <div className={'nx-auth-img'} aria-hidden>
                        {background === 'video' && auth.video && (auth.videoMobile || !smallScreen) && (
                            <AuthVideo id={auth.video} start={auth.videoStart ?? 0} zoom={auth.videoZoom ?? 115} mobile={Boolean(auth.videoMobile)} />
                        )}
                    </div>
                    {showCopy && (
                        <div className={'nx-auth-copy'}>
                            {auth.headline && <h2>{auth.headline}</h2>}
                            {auth.tagline && <p>{auth.tagline}</p>}
                            {features.length > 0 && (
                                <ul className={'nx-auth-feats'}>
                                    {features.map((f, i) => (
                                        <li key={i}>
                                            <span>
                                                <Fa icon={f.icon} />
                                            </span>
                                            {f.text}
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {stats.length > 0 && (
                                <div className={'nx-auth-stats'}>
                                    {stats.map((st) => (
                                        <div key={st.key}>
                                            <strong>{new Intl.NumberFormat().format(st.value)}</strong>
                                            <span>{st.label}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {auth.quote && (
                                <figure className={'nx-auth-quote'}>
                                    <blockquote>“{auth.quote.text}”</blockquote>
                                    {auth.quote.author && <figcaption>{auth.quote.author}</figcaption>}
                                </figure>
                            )}
                        </div>
                    )}
                </div>
            )}

            {switchers && (
                <div className={'nx-auth-switch'}>
                    {topbar?.languages && <LanguageMenu />}
                    {topbar?.modes && <ModeToggle />}
                </div>
            )}

            <main className={'nx-auth-panel'}>
                <div className={'nx-auth-form'}>
                    <div className={'nx-auth-logo'}>
                        <NexoraLogo large />
                    </div>
                    {auth.notice && (
                        <div className={'nx-auth-notice'} data-type={auth.notice.type} role={'status'}>
                            <Fa icon={auth.notice.type === 'success' ? 'circle-check' : auth.notice.type === 'info' ? 'circle-info' : 'triangle-exclamation'} />
                            <span>{auth.notice.text}</span>
                        </div>
                    )}
                    {title && <h1 className={'nx-auth-title'}>{title}</h1>}
                    {subtitle && <p className={'nx-auth-sub'}>{subtitle}</p>}
                    <Form form={form} className={'nx-auth-fields'}>
                        {children}
                    </Form>
                    {(auth.links?.length ?? 0) > 0 && (
                        <nav className={'nx-auth-footlinks'} aria-label={'Links'}>
                            {auth.links!.map((l, i) => (
                                <a key={i} href={l.url} {...(/^https:\/\//i.test(l.url) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                                    {l.label}
                                </a>
                            ))}
                        </nav>
                    )}
                    <AuthAdSlot />
                </div>
                <Credits className={'nx-auth-credits'} />
            </main>
        </div>
    );
}
