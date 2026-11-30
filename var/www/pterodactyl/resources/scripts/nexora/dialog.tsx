/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:33176fef09
 */
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Fa from '@/nexora/Fa';

/**
 * In-theme replacement for window.confirm / window.prompt:
 *
 *   if (!(await askConfirm({ title: 'Kill the server?', danger: true }))) return;
 *   const reason = await askText({ title: 'Ban Steve', label: 'Reason', optional: true }); // null = cancelled
 *
 * The dialog mounts itself once (its own React root on <body>), so callers need no provider.
 */

type Tone = 'default' | 'danger' | 'warn';

interface Base {
    title: string;
    text?: string;
    icon?: string;
    tone?: Tone;
    confirm?: string;
    cancel?: string;
}

export interface ConfirmOptions extends Base {}

export interface TextOptions extends Base {
    label?: string;
    placeholder?: string;
    value?: string;
    /** Empty input is allowed (resolves ''). Default false: the button stays disabled until something is typed. */
    optional?: boolean;
    multiline?: boolean;
    maxLength?: number;
}

type Request =
    | { kind: 'confirm'; opts: ConfirmOptions; resolve: (v: boolean) => void }
    | { kind: 'text'; opts: TextOptions; resolve: (v: string | null) => void };

let push: ((r: Request) => void) | null = null;
const waiting: Request[] = [];

function mount() {
    if (push || typeof document === 'undefined') return;
    const el = document.createElement('div');
    el.id = 'nx-dialog-root';
    document.body.appendChild(el);
    createRoot(el).render(<Host />);
}

function open(r: Request) {
    if (push) push(r);
    else {
        waiting.push(r);
        mount();
    }
}

export function askConfirm(opts: ConfirmOptions): Promise<boolean> {
    if (typeof document === 'undefined') return Promise.resolve(false);
    return new Promise((resolve) => open({ kind: 'confirm', opts, resolve }));
}

export function askText(opts: TextOptions): Promise<string | null> {
    if (typeof document === 'undefined') return Promise.resolve(null);
    return new Promise((resolve) => open({ kind: 'text', opts, resolve }));
}

function Host() {
    const [queue, setQueue] = useState<Request[]>(() => waiting.splice(0));
    useEffect(() => {
        push = (r) => setQueue((q) => [...q, r]);
        return () => {
            push = null;
        };
    }, []);
    const current = queue[0];
    if (!current) return null;
    const done = () => setQueue((q) => q.slice(1));
    return <Dialog key={queue.length + ':' + current.opts.title} req={current} onDone={done} />;
}

function Dialog({ req, onDone }: { req: Request; onDone: () => void }) {
    const o = req.opts;
    const isText = req.kind === 'text';
    const t = req.kind === 'text' ? req.opts : null;
    const [value, setValue] = useState(t?.value ?? '');
    const [leaving, setLeaving] = useState(false);
    const inputRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
    const okRef = useRef<HTMLButtonElement>(null);
    const tone: Tone = o.tone ?? 'default';
    const blocked = isText && !t?.optional && value.trim() === '';

    const finish = (ok: boolean) => {
        if (leaving) return;
        setLeaving(true);
        if (req.kind === 'confirm') req.resolve(ok);
        else req.resolve(ok ? value.trim() : null);
        setTimeout(onDone, 140);
    };

    useEffect(() => {
        const focus = () => (isText ? inputRef.current?.focus() : okRef.current?.focus());
        const id = window.setTimeout(focus, 30);
        const key = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                finish(false);
            }
        };
        window.addEventListener('keydown', key);
        return () => {
            window.clearTimeout(id);
            window.removeEventListener('keydown', key);
        };
    });

    const icon = o.icon ?? (isText ? 'pen' : tone === 'danger' ? 'triangle-exclamation' : 'circle-question');

    return (
        <div className={'nx-modal-wrap nx-dlg-wrap' + (leaving ? ' is-leaving' : '')} onMouseDown={(e) => e.target === e.currentTarget && finish(false)}>
            <form
                className={'nx-modal nx-dlg'}
                data-tone={tone}
                role={isText ? 'dialog' : 'alertdialog'}
                aria-modal={'true'}
                aria-label={o.title}
                onSubmit={(e) => {
                    e.preventDefault();
                    if (!blocked) finish(true);
                }}
            >
                <div className={'nx-dlg-head'}>
                    <span className={'nx-dlg-icon'}>
                        <Fa icon={icon} />
                    </span>
                    <div className={'nx-dlg-text'}>
                        <strong>{o.title}</strong>
                        {o.text && <p>{o.text}</p>}
                    </div>
                </div>
                {t && (
                    <label className={'nx-dlg-field'}>
                        {t.label && (
                            <span>
                                {t.label}
                                {t.optional && <em>optional</em>}
                            </span>
                        )}
                        {t.multiline ? (
                            <textarea
                                ref={inputRef}
                                rows={3}
                                value={value}
                                maxLength={t.maxLength}
                                placeholder={t.placeholder}
                                onChange={(e) => setValue(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault();
                                        if (!blocked) finish(true);
                                    }
                                }}
                            />
                        ) : (
                            <input ref={inputRef} type={'text'} value={value} maxLength={t.maxLength} placeholder={t.placeholder} onChange={(e) => setValue(e.target.value)} />
                        )}
                        {t.maxLength && t.maxLength > 0 && (
                            <small>
                                {value.length}/{t.maxLength}
                            </small>
                        )}
                    </label>
                )}
                <div className={'nx-dlg-foot'}>
                    <button type={'button'} className={'nx-btn'} onClick={() => finish(false)}>
                        {o.cancel ?? 'Cancel'}
                    </button>
                    <button ref={okRef} type={'submit'} className={'nx-btn ' + (tone === 'danger' ? 'nx-btn-danger' : 'nx-btn-primary')} disabled={blocked}>
                        {o.confirm ?? (isText ? 'Send' : 'Confirm')}
                    </button>
                </div>
            </form>
        </div>
    );
}
