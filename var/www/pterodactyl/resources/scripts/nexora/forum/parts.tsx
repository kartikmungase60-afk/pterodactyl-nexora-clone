/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:def4787502
 */
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { ClipboardEvent as ReactClipboardEvent, CSSProperties, ReactNode } from 'react';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { relTime } from '@/nexora/server/ui';
import type { ForumAuthor } from '@/nexora/forum/api';

/* Pieces shared by the forum pages and Admin -> Forum. */

/* ------------------------------------------------------------------ verified badge */

/** Scalloped rosette (like the Instagram badge): 16 soft bumps around a circle. */
const ROSETTE = (() => {
    const pts: string[] = [];
    const n = 192;
    for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = 10.6 + 1.25 * Math.cos(a * 16);
        pts.push(`${(12 + r * Math.sin(a)).toFixed(2)},${(12 - r * Math.cos(a)).toFixed(2)}`);
    }
    return `M${pts.join('L')}Z`;
})();

export function VerifiedBadge({ size = 16, color, label, className }: { size?: number; color?: string; label?: string; className?: string }) {
    const cfg = getNexoraConfig().forum;
    const fill = color || cfg?.badgeColor || '#0095f6';
    const title = label || cfg?.badgeLabel || 'Verified';
    return (
        <svg className={'nx-fr-badge' + (className ? ` ${className}` : '')} width={size} height={size} viewBox={'0 0 24 24'} role={'img'} aria-label={title}>
            <title>{title}</title>
            <path d={ROSETTE} fill={fill} />
            <path d={'M7.4 12.3l3.1 3.1 6.1-6.4'} fill={'none'} stroke={'#fff'} strokeWidth={2.3} strokeLinecap={'round'} strokeLinejoin={'round'} />
        </svg>
    );
}

/* ------------------------------------------------------------------ avatars + author line */

const HUES = [262, 199, 152, 24, 330, 46, 291, 172, 4, 221];

export function Avatar({ user, size = 36 }: { user: Pick<ForumAuthor, 'avatar' | 'username' | 'id'> | null; size?: number }) {
    const [broken, setBroken] = useState(false);
    const name = user?.username || '?';
    if (user?.avatar && !broken) {
        return <img className={'nx-fr-av'} src={user.avatar} alt={''} width={size} height={size} style={{ width: size, height: size }} onError={() => setBroken(true)} />;
    }
    const hue = HUES[(user?.id ?? 0) % HUES.length];
    return (
        <span className={'nx-fr-av is-letter'} style={{ width: size, height: size, fontSize: size * 0.42, background: `hsl(${hue} 70% 45% / .18)`, color: `hsl(${hue} 80% 70%)` }} aria-hidden>
            {name.slice(0, 1).toUpperCase()}
        </span>
    );
}

/** Username with the verified badge, the staff label and the title. */
export function AuthorName({ user, small, chips = true }: { user: ForumAuthor | null; small?: boolean; chips?: boolean }) {
    if (!user) return <span className={'nx-fr-name is-gone'}>deleted user</span>;
    return (
        <span className={'nx-fr-name' + (small ? ' is-small' : '')}>
            <strong>{user.username}</strong>
            {user.verified && <VerifiedBadge size={small ? 13 : 15} />}
            {chips && user.role && (
                <em className={'nx-fr-role'} data-custom={user.roleColor ? '' : undefined} style={user.roleColor ? ({ '--nx-role': user.roleColor } as CSSProperties) : undefined}>
                    {user.role}
                </em>
            )}
            {chips && user.title && <em className={'nx-fr-title'}>{user.title}</em>}
        </span>
    );
}

export function CategoryChip({ c, onClick }: { c: { name: string; color: string; icon: string }; onClick?: () => void }) {
    const body = (
        <>
            <Fa icon={c.icon || 'comments'} /> {c.name}
        </>
    );
    return onClick ? (
        <button type={'button'} className={'nx-fr-cat'} style={{ ['--c' as string]: c.color }} onClick={onClick}>
            {body}
        </button>
    ) : (
        <span className={'nx-fr-cat'} style={{ ['--c' as string]: c.color }}>
            {body}
        </span>
    );
}

export const ago = (iso: string | null | undefined) => relTime(iso) || '';

export const compact = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n));

/* ------------------------------------------------------------------ text */

const URL_RE = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

/** `code`, **bold**, links. Text only, no HTML is ever injected. */
function inline(text: string, key: string): ReactNode[] {
    const out: ReactNode[] = [];
    const parts = text.split(/(`[^`\n]+`)/g);
    parts.forEach((part, i) => {
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
            out.push(<code key={`${key}c${i}`}>{part.slice(1, -1)}</code>);
            return;
        }
        part.split(/(\*\*[^*\n]+\*\*)/g).forEach((bit, j) => {
            if (bit.startsWith('**') && bit.endsWith('**') && bit.length > 4) {
                out.push(<strong key={`${key}b${i}-${j}`}>{bit.slice(2, -2)}</strong>);
                return;
            }
            bit.split(URL_RE).forEach((seg, k) => {
                if (!seg) return;
                if (/^https?:\/\//.test(seg)) {
                    out.push(
                        <a key={`${key}u${i}-${j}-${k}`} href={seg} target={'_blank'} rel={'nofollow noopener noreferrer ugc'}>
                            {seg.replace(/^https?:\/\//, '').slice(0, 60)}
                            {seg.length > 68 ? '…' : ''}
                        </a>
                    );
                } else out.push(<Fragment key={`${key}t${i}-${j}-${k}`}>{seg}</Fragment>);
            });
        });
    });
    return out;
}

/** Forum text: ```code blocks```, paragraphs, "> quotes", "- lists", `code`, **bold** and links. */
export function ForumText({ text }: { text: string }) {
    const blocks = useMemo(() => {
        const out: ReactNode[] = [];
        const chunks = text.replace(/\r\n/g, '\n').split(/```/);
        chunks.forEach((chunk, ci) => {
            if (ci % 2 === 1) {
                const nl = chunk.indexOf('\n');
                const lang = nl > -1 ? chunk.slice(0, nl).trim() : '';
                const code = nl > -1 && /^[\w+-]{0,20}$/.test(lang) ? chunk.slice(nl + 1) : chunk;
                out.push(
                    <pre key={`p${ci}`} className={'nx-fr-pre'} data-lang={lang && /^[\w+-]{1,20}$/.test(lang) ? lang : undefined}>
                        <code>{code.replace(/\n$/, '')}</code>
                    </pre>
                );
                return;
            }
            chunk
                .split(/\n{2,}/)
                .map((b) => b.replace(/^\n+|\n+$/g, ''))
                .filter(Boolean)
                .forEach((block, bi) => {
                    // A block can mix lines: "What I tried:" followed by "- a" / "- b" becomes a paragraph and a list.
                    type Kind = 'p' | 'ul' | 'ol' | 'q';
                    const kindOf = (l: string): Kind => (/^\s*>/.test(l) ? 'q' : /^\s*[-*•]\s+/.test(l) ? 'ul' : /^\s*\d+[.)]\s+/.test(l) ? 'ol' : 'p');
                    const runs: { kind: Kind; lines: string[] }[] = [];
                    block.split('\n').forEach((l) => {
                        const k = kindOf(l);
                        const last = runs[runs.length - 1];
                        if (last && last.kind === k) last.lines.push(l);
                        else runs.push({ kind: k, lines: [l] });
                    });
                    runs.forEach(({ kind, lines }, ri) => {
                        const key = `b${ci}-${bi}-${ri}`;
                        if (kind === 'q') {
                            out.push(<blockquote key={key}>{lines.map((l, li) => <Fragment key={li}>{li > 0 && <br />}{inline(l.replace(/^\s*>\s?/, ''), `${key}-${li}`)}</Fragment>)}</blockquote>);
                        } else if (kind === 'ul') {
                            out.push(<ul key={key}>{lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*[-*•]\s+/, ''), `${key}-${li}`)}</li>)}</ul>);
                        } else if (kind === 'ol') {
                            out.push(<ol key={key} start={Number(lines[0].match(/^\s*(\d+)/)?.[1] ?? 1)}>{lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*\d+[.)]\s+/, ''), `${key}-${li}`)}</li>)}</ol>);
                        } else {
                            out.push(<p key={key}>{lines.map((l, li) => <Fragment key={li}>{li > 0 && <br />}{inline(l, `${key}-${li}`)}</Fragment>)}</p>);
                        }
                    });
                });
        });
        return out;
    }, [text]);
    return <div className={'nx-fr-text'}>{blocks}</div>;
}

/* ------------------------------------------------------------------ pictures */

const MAX_MB = 5;

export function usePictures(max: number) {
    const [files, setFiles] = useState<File[]>([]);
    const add = (list: FileList | File[] | null) => {
        if (!list) return;
        const next = [...files];
        for (const f of Array.from(list)) {
            if (!/^image\/(png|jpe?g|webp|gif)$/.test(f.type)) {
                toast.error(`${f.name || 'Picture'}: only PNG, JPG, WEBP or GIF.`);
                continue;
            }
            if (f.size > MAX_MB * 1024 * 1024) {
                toast.error(`${f.name || 'Picture'} is larger than ${MAX_MB} MB.`);
                continue;
            }
            if (next.length >= max) {
                toast.error(`At most ${max} pictures per post.`);
                break;
            }
            next.push(f);
        }
        setFiles(next);
    };
    /** Pictures pasted into the text box (screenshots). */
    const onPaste = (e: ReactClipboardEvent) => {
        const pics = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
        if (pics.length) {
            e.preventDefault();
            add(pics);
        }
    };
    return { files, setFiles, add, onPaste };
}

export function PicturePicker({ files, setFiles, add, max }: { files: File[]; setFiles: (f: File[]) => void; add: (l: FileList | null) => void; max: number }) {
    const input = useRef<HTMLInputElement>(null);
    const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
    useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
    return (
        <div className={'nx-fr-pics'}>
            {urls.map((u, i) => (
                <span key={u} className={'nx-fr-pic'}>
                    <img src={u} alt={''} />
                    <button type={'button'} onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={'Remove picture'}>
                        <Fa icon={'xmark'} />
                    </button>
                </span>
            ))}
            {files.length < max && (
                <button type={'button'} className={'nx-fr-pic-add'} onClick={() => input.current?.click()}>
                    <Fa icon={'image'} />
                    <span>
                        Add picture <small>{files.length}/{max}</small>
                    </span>
                </button>
            )}
            <input
                ref={input}
                type={'file'}
                accept={'image/png,image/jpeg,image/webp,image/gif'}
                multiple
                hidden
                onChange={(e) => {
                    add(e.target.files);
                    e.target.value = '';
                }}
            />
        </div>
    );
}

/** Pictures of a post; a click opens them big. */
export function Gallery({ images }: { images: string[] }) {
    const [open, setOpen] = useState<number | null>(null);
    useEffect(() => {
        if (open === null) return;
        const key = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(null);
            if (e.key === 'ArrowRight') setOpen((o) => (o === null ? o : (o + 1) % images.length));
            if (e.key === 'ArrowLeft') setOpen((o) => (o === null ? o : (o - 1 + images.length) % images.length));
        };
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    }, [open, images.length]);
    if (!images.length) return null;
    return (
        <>
            <div className={'nx-fr-gallery'} data-count={Math.min(images.length, 4)}>
                {images.map((src, i) => (
                    <button key={src} type={'button'} onClick={() => setOpen(i)} aria-label={'Open picture'}>
                        <img src={src} alt={''} loading={'lazy'} />
                    </button>
                ))}
            </div>
            {open !== null && (
                <div className={'nx-fr-lightbox'} onClick={() => setOpen(null)} role={'dialog'} aria-modal={'true'}>
                    <img src={images[open]} alt={''} onClick={(e) => e.stopPropagation()} />
                    <div className={'nx-fr-lightbox-bar'} onClick={(e) => e.stopPropagation()}>
                        {images.length > 1 && (
                            <button type={'button'} onClick={() => setOpen((open - 1 + images.length) % images.length)} aria-label={'Previous'}>
                                <Fa icon={'chevron-left'} />
                            </button>
                        )}
                        <span>
                            {open + 1} / {images.length}
                        </span>
                        {images.length > 1 && (
                            <button type={'button'} onClick={() => setOpen((open + 1) % images.length)} aria-label={'Next'}>
                                <Fa icon={'chevron-right'} />
                            </button>
                        )}
                        <a href={images[open]} target={'_blank'} rel={'noopener noreferrer'} aria-label={'Open original'}>
                            <Fa icon={'up-right-from-square'} />
                        </a>
                        <button type={'button'} onClick={() => setOpen(null)} aria-label={'Close'}>
                            <Fa icon={'xmark'} />
                        </button>
                    </div>
                </div>
            )}
        </>
    );
}

/* ------------------------------------------------------------------ composer */

/** Text box with a small toolbar (bold, code, code block, quote, list), a preview and the picture picker. */
export function Composer({
    value,
    onChange,
    placeholder,
    rows = 8,
    pictures,
    maxImages,
    footer,
    error,
    autoFocus,
}: {
    value: string;
    onChange: (v: string) => void;
    placeholder: string;
    rows?: number;
    pictures?: ReturnType<typeof usePictures> | null;
    maxImages?: number;
    footer?: ReactNode;
    error?: string | null;
    autoFocus?: boolean;
}) {
    const ref = useRef<HTMLTextAreaElement>(null);
    const [tab, setTab] = useState<'write' | 'preview'>('write');
    const [drag, setDrag] = useState(false);

    const wrap = (before: string, after = before, sample = 'text') => {
        const el = ref.current;
        if (!el) return;
        const { selectionStart: s, selectionEnd: e } = el;
        const picked = value.slice(s, e) || sample;
        const next = value.slice(0, s) + before + picked + after + value.slice(e);
        onChange(next);
        requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(s + before.length, s + before.length + picked.length);
        });
    };
    const prefix = (mark: string) => {
        const el = ref.current;
        if (!el) return;
        const s = value.lastIndexOf('\n', el.selectionStart - 1) + 1;
        const e = el.selectionEnd;
        const body = value.slice(s, e) || 'text';
        const next = value.slice(0, s) + body.split('\n').map((l) => mark + l).join('\n') + value.slice(Math.max(e, s));
        onChange(next);
        requestAnimationFrame(() => el.focus());
    };

    return (
        <div
            className={'nx-fr-composer' + (drag ? ' is-drag' : '') + (error ? ' is-bad' : '')}
            onDragOver={(e) => {
                if (pictures && e.dataTransfer.types.includes('Files')) {
                    e.preventDefault();
                    setDrag(true);
                }
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
                if (!pictures) return;
                e.preventDefault();
                setDrag(false);
                pictures.add(e.dataTransfer.files);
            }}
        >
            <div className={'nx-fr-tools'}>
                <div className={'nx-fr-tabs'}>
                    <button type={'button'} className={tab === 'write' ? 'on' : ''} onClick={() => setTab('write')}>Write</button>
                    <button type={'button'} className={tab === 'preview' ? 'on' : ''} onClick={() => setTab('preview')}>Preview</button>
                </div>
                {tab === 'write' && (
                    <div className={'nx-fr-fmt'}>
                        <button type={'button'} title={'Bold'} onClick={() => wrap('**')}><Fa icon={'bold'} /></button>
                        <button type={'button'} title={'Inline code'} onClick={() => wrap('`', '`', 'code')}><Fa icon={'code'} /></button>
                        <button type={'button'} title={'Code block / log'} onClick={() => wrap('\n```\n', '\n```\n', 'paste your log or config here')}><Fa icon={'file-code'} /></button>
                        <button type={'button'} title={'Quote'} onClick={() => prefix('> ')}><Fa icon={'quote-left'} /></button>
                        <button type={'button'} title={'List'} onClick={() => prefix('- ')}><Fa icon={'list-ul'} /></button>
                    </div>
                )}
            </div>
            {tab === 'write' ? (
                <textarea
                    ref={ref}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    onPaste={pictures?.onPaste}
                    rows={rows}
                    maxLength={10000}
                    placeholder={placeholder}
                    autoFocus={autoFocus}
                />
            ) : (
                <div className={'nx-fr-preview'}>{value.trim() ? <ForumText text={value} /> : <p className={'nx-fr-muted'}>Nothing to preview yet.</p>}</div>
            )}
            {error && (
                <div className={'nx-fr-alert'} role={'alert'}>
                    <Fa icon={'shield-halved'} />
                    <span>{error}</span>
                </div>
            )}
            {pictures && maxImages ? <PicturePicker files={pictures.files} setFiles={pictures.setFiles} add={pictures.add} max={maxImages} /> : null}
            <div className={'nx-fr-composer-foot'}>
                <small className={'nx-fr-muted'}>
                    <span className={'nx-fr-hint'}><Fa icon={'circle-info'} /> **bold**, `code`, ``` for logs{pictures ? ', paste or drop screenshots' : ''}</span>
                    <span className={'nx-fr-count' + (value.length > 9500 ? ' is-warn' : '')}>{value.length}/10000</span>
                </small>
                {footer}
            </div>
        </div>
    );
}
