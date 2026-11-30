/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:57990eb5d8
 */
import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import Fa from '@/nexora/Fa';
import { routeHref } from '@/nexora/routes/history';
import { getNexoraConfig } from '@/nexora/config';

/*
 * Nexora error pages (Theme Editor → Error Pages): the "page not found" screen of the panel, and
 * the server error, access denied and busy screens. Used by components/elements/ScreenBlock.tsx,
 * which every panel page imports for these screens, so they all get the same look.
 */

export type ErrorKind = 'notfound' | 'error' | 'denied' | 'busy';

const DEFAULT_TEXT: Record<ErrorKind, { title: string; text: string; icon: string; code: string }> = {
    notfound: { title: 'Page not found', text: 'The page you are looking for does not exist, was moved, or you do not have access to it.', icon: 'compass', code: '404' },
    error: { title: 'Something went wrong', text: 'An unexpected error happened. Try again in a moment.', icon: 'triangle-exclamation', code: '500' },
    denied: { title: 'Access denied', text: 'You do not have permission to open this page.', icon: 'lock', code: '403' },
    busy: { title: 'Please wait', text: 'This server is busy right now.', icon: 'hourglass-half', code: '' },
};

/** Floating game icons behind the big code (style "orbit"). */
const ORBIT = ['cube', 'gamepad', 'server', 'radiation', 'car-side', 'dragon', 'crosshairs', 'shield-halved'];

function Art({ kind, code, style }: { kind: ErrorKind; code: string; style: string }) {
    if (style === 'minimal' || !code) {
        return (
            <span className={'nx-err-badge'} aria-hidden>
                <Fa icon={DEFAULT_TEXT[kind].icon} />
            </span>
        );
    }
    return (
        <div className={'nx-err-art'} aria-hidden>
            {style === 'orbit' && (
                <div className={'nx-err-orbit'}>
                    {ORBIT.map((icon, i) => (
                        <span key={icon} style={{ '--i': i } as CSSProperties}>
                            <Fa icon={icon} />
                        </span>
                    ))}
                </div>
            )}
            <strong className={'nx-err-code'} data-text={code}>
                {code}
            </strong>
        </div>
    );
}

export default function ErrorScreen({
    kind,
    title,
    message,
    image,
    onRetry,
    onBack,
    className,
}: {
    kind: ErrorKind;
    title?: string;
    message?: string;
    image?: string;
    onRetry?: () => void;
    onBack?: () => void;
    className?: string;
}) {
    const cfg = getNexoraConfig().errorPage;
    const style = cfg?.style ?? 'orbit';
    const def = DEFAULT_TEXT[kind];
    const isDefaultTitle = !title || title === '404' || title === 'Something went wrong' || title === 'Access Denied';
    const heading = kind === 'notfound' && cfg?.title && isDefaultTitle ? cfg.title : isDefaultTitle ? def.title : title!;
    const text = kind === 'notfound' && cfg?.text && (!message || message === 'The requested resource was not found.') ? cfg.text : message || def.text;
    const [path, setPath] = useState('');
    useEffect(() => setPath(window.location.pathname), []);

    const actions: ReactNode[] = [];
    if (onRetry) {
        actions.push(
            <button key={'retry'} type={'button'} className={'nx-btn nx-btn-primary'} onClick={onRetry}>
                <Fa icon={'rotate'} /> Try again
            </button>
        );
    }
    if (kind !== 'busy') {
        actions.push(
            <a key={'home'} className={'nx-btn' + (onRetry ? '' : ' nx-btn-primary')} href={'/'}>
                <Fa icon={'house'} /> {cfg?.button || 'Back to dashboard'}
            </a>
        );
        actions.push(
            <button
                key={'back'}
                type={'button'}
                className={'nx-btn'}
                onClick={() => {
                    if (onBack) onBack();
                    else if (window.history.length > 1) window.history.back();
                    else window.location.href = routeHref('dashboard');
                }}
            >
                <Fa icon={'arrow-left'} /> Go back
            </button>
        );
    }
    if (cfg?.support && kind !== 'busy') {
        actions.push(
            <a key={'support'} className={'nx-btn nx-btn-ghost'} href={cfg.support} target={cfg.support.startsWith('/') ? undefined : '_blank'} rel={'noopener noreferrer'}>
                <Fa icon={'headset'} /> {cfg.supportLabel || 'Contact support'}
            </a>
        );
    }

    return (
        <div className={'nx-err' + (className ? ` ${className}` : '')} data-kind={kind} data-style={style}>
            <div className={'nx-err-glow'} aria-hidden />
            <div className={'nx-err-card'}>
                {image && kind === 'busy' ? <img className={'nx-err-image'} src={image} alt={''} /> : <Art kind={kind} code={def.code} style={style} />}
                <h1>{heading}</h1>
                <p>{text}</p>
                {kind === 'notfound' && path && path !== '/' && (
                    <code className={'nx-err-path'}>
                        <Fa icon={'link-slash'} /> {path}
                    </code>
                )}
                {actions.length > 0 && <div className={'nx-err-actions'}>{actions}</div>}
            </div>
        </div>
    );
}
