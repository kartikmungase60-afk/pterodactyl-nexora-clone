/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:0d97ec695f
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';

/*
 * Shared pieces of the Nexora server pages (Files, Backups, Network, Startup, Settings, Users, Schedules):
 * one card with a toolbar on top and a plain table below, small buttons, a ⋮ menu per row.
 */

export const clientApi = (id: string, path = '') => `/api/client/servers/${encodeURIComponent(id)}${path}`;
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

/** Full date like "9/26/2026, 4:30:21 PM". */
export const fullDate = (iso?: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString();
};

export function relTime(iso?: string | null): string {
    if (!iso) return '';
    const s = (new Date(iso).getTime() - Date.now()) / 1000;
    if (!Number.isFinite(s)) return '';
    const a = Math.abs(s);
    const unit = a < 60 ? 'now' : a < 3600 ? `${Math.round(a / 60)}m` : a < 86400 ? `${Math.round(a / 3600)}h` : `${Math.round(a / 86400)}d`;
    if (unit === 'now') return 'just now';
    return s < 0 ? `${unit} ago` : `in ${unit}`;
}

export function bytesText(n: number): string {
    if (!n) return '0 B';
    const u = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
    const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
    return `${(n / 1024 ** i).toFixed(i ? (n / 1024 ** i < 10 ? 2 : 1) : 0).replace(/\.0+$/, '')} ${u[i]}`;
}

/** The client API server resource (sftp details, description, docker image...). */
export interface ClientServer {
    attributes: {
        identifier: string;
        uuid: string;
        name: string;
        description: string | null;
        node: string;
        sftp_details: { ip: string; port: number };
        docker_image: string;
        status: string | null;
        skip_scripts?: boolean;
        feature_limits: { databases: number | null; allocations: number | null; backups: number | null };
    };
    meta?: { is_server_owner?: boolean; user_permissions?: string[] };
}

export const getClientServer = (id: string) => request<ClientServer>('GET', clientApi(id));

export function Card({ className, children }: { className?: string; children: ReactNode }) {
    return <section className={'esp' + (className ? ` ${className}` : '')}>{children}</section>;
}

/** Toolbar at the top of a card: title (or search) on the left, buttons on the right. */
export function Bar({ title, sub, left, children }: { title?: ReactNode; sub?: ReactNode; left?: ReactNode; children?: ReactNode }) {
    return (
        <div className={'esp-bar'}>
            {left ?? (
                <div className={'esp-bar-title'}>
                    {title && <h2>{title}</h2>}
                    {sub && <p>{sub}</p>}
                </div>
            )}
            {children && <div className={'esp-bar-actions'}>{children}</div>}
        </div>
    );
}

export function Search({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
    return (
        <label className={'esp-search'}>
            <Fa icon={'magnifying-glass'} />
            <input type={'search'} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        </label>
    );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: string; primary?: boolean; danger?: boolean; busy?: boolean };

export function Btn({ icon, primary, danger, busy, className, children, type, ...rest }: BtnProps) {
    return (
        <button
            type={type ?? 'button'}
            className={'esp-btn' + (primary ? ' is-primary' : '') + (danger ? ' is-danger' : '') + (className ? ` ${className}` : '')}
            {...rest}
            disabled={rest.disabled || busy}
        >
            {busy ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : icon ? <Fa icon={icon} /> : null}
            {children && <span>{children}</span>}
        </button>
    );
}

export interface MenuItem {
    label: string;
    icon?: string;
    danger?: boolean;
    hidden?: boolean;
    disabled?: boolean;
    onClick: () => void;
}

/** ⋮ button with a small menu. */
export function Kebab({ items, label = 'Actions' }: { items: MenuItem[]; label?: string }) {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
    const ref = useRef<HTMLDivElement>(null);
    const btnRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const shown = items.filter((i) => !i.hidden);

    // The menu lives in <body> (position: fixed), so a table / card with overflow can never cut it off.
    const place = () => {
        const b = btnRef.current?.getBoundingClientRect();
        if (!b) return;
        const h = menuRef.current?.offsetHeight ?? shown.length * 36 + 12;
        const below = window.innerHeight - b.bottom;
        const right = Math.max(8, window.innerWidth - b.right);
        setPos(below < h + 12 && b.top > h + 12 ? { bottom: window.innerHeight - b.top + 4, right } : { top: b.bottom + 4, right });
    };

    useLayoutEffect(() => {
        if (open) place();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, shown.length]);

    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent) => {
            const t = e.target as Node;
            if (!ref.current?.contains(t) && !menuRef.current?.contains(t)) setOpen(false);
        };
        const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
        const shut = () => setOpen(false);
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', key);
        window.addEventListener('resize', shut);
        window.addEventListener('scroll', shut, true);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', key);
            window.removeEventListener('resize', shut);
            window.removeEventListener('scroll', shut, true);
        };
    }, [open]);

    if (shown.length === 0) return <span className={'esp-kebab-space'} />;
    return (
        <div className={'esp-kebab' + (open ? ' is-open' : '')} ref={ref} onClick={(e) => e.stopPropagation()}>
            <button ref={btnRef} type={'button'} className={'esp-kebab-btn'} aria-label={label} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
                <Fa icon={'ellipsis-vertical'} />
            </button>
            {open &&
                createPortal(
                    <div
                        ref={menuRef}
                        className={'esp-menu is-floating'}
                        role={'menu'}
                        style={{ top: pos?.top, bottom: pos?.bottom, right: pos?.right ?? 8, visibility: pos ? 'visible' : 'hidden' }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {shown.map((i) => (
                            <button
                                key={i.label}
                                type={'button'}
                                role={'menuitem'}
                                className={i.danger ? 'is-danger' : ''}
                                disabled={i.disabled}
                                onClick={() => {
                                    setOpen(false);
                                    i.onClick();
                                }}
                            >
                                {i.icon && <Fa icon={i.icon} />}
                                {i.label}
                            </button>
                        ))}
                    </div>,
                    document.body,
                )}
        </div>
    );
}

export function Empty({ icon, title, text, children }: { icon: string; title: string; text?: ReactNode; children?: ReactNode }) {
    return (
        <div className={'esp-empty'}>
            <span>
                <Fa icon={icon} />
            </span>
            <strong>{title}</strong>
            {text && <p>{text}</p>}
            {children}
        </div>
    );
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
    return (
        <>
            {Array.from({ length: rows }, (_, i) => (
                <div key={i} className={'esp-tr is-skeleton'}>
                    <span className={'nx-skel'} style={{ width: `${30 + ((i * 17) % 35)}%` }} />
                </div>
            ))}
        </>
    );
}

export function ErrorRow({ error, retry }: { error: unknown; retry: () => void }) {
    return (
        <div className={'esp-error'}>
            <span>{errorText(error)}</span>
            <Btn icon={'rotate'} onClick={retry}>
                Try again
            </Btn>
        </div>
    );
}

export function Toggle({ on, onChange, disabled, label }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label?: string }) {
    return (
        <button type={'button'} role={'switch'} aria-checked={on} aria-label={label} className={'esp-switch' + (on ? ' is-on' : '')} disabled={disabled} onClick={() => onChange(!on)}>
            <span />
        </button>
    );
}

/** Small modal in the theme style (title, body, footer). */
export function Modal({
    title,
    text,
    onClose,
    children,
    footer,
    wide,
    busy,
}: {
    title: ReactNode;
    text?: ReactNode;
    onClose: () => void;
    children?: ReactNode;
    footer?: ReactNode;
    wide?: boolean;
    busy?: boolean;
}) {
    useEffect(() => {
        const key = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    }, [busy, onClose]);
    // Rendered in <body> (a portal), never inside the page card that opened it. Cards such as Account → Balance clip their
    // content (overflow: hidden), which made the window open squeezed inside the card instead of over the whole page.
    const dialog = (
        <div className={'nx-modal-wrap nx-dlg-wrap'} onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
            <div className={'nx-modal esp-modal' + (wide ? ' is-wide' : '')} role={'dialog'} aria-modal={'true'}>
                <div className={'esp-modal-head'}>
                    <div>
                        <strong>{title}</strong>
                        {text && <p>{text}</p>}
                    </div>
                    <button type={'button'} className={'esp-kebab-btn'} onClick={onClose} aria-label={'Close'} disabled={busy}>
                        <Fa icon={'xmark'} />
                    </button>
                </div>
                {children && <div className={'esp-modal-body'}>{children}</div>}
                {footer && <div className={'esp-modal-foot'}>{footer}</div>}
            </div>
        </div>
    );

    return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body);
}

export function Field({ label, hint, error, children, aside }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode; aside?: ReactNode }) {
    return (
        <label className={'esp-field' + (error ? ' is-bad' : '')}>
            <span className={'esp-field-label'}>
                {label}
                {aside && <small>{aside}</small>}
            </span>
            {children}
            {error ? <em>{error}</em> : hint ? <small className={'esp-field-hint'}>{hint}</small> : null}
        </label>
    );
}

/** Pager under a table. */
export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
    if (pages <= 1) return null;
    return (
        <div className={'esp-pager'}>
            <Btn icon={'chevron-left'} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={'Previous page'} />
            <span>
                Page {page} of {pages}
            </span>
            <Btn icon={'chevron-right'} disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={'Next page'} />
        </div>
    );
}
