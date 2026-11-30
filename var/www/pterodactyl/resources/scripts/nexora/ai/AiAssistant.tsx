/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:44e5caf2cc
 */
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from 'react';
import Fa from '@/nexora/Fa';
import { canRole, getNexoraConfig } from '@/nexora/config';
import { request } from '@/nexora/dashboard/api';
import { ForumText } from '@/nexora/forum/parts';
import { useServerDetails, useServerId } from '@/nexora/useServer';

/*
 * AI Assistant (Theme Editor -> Addons -> AI Assistant): a chat button in the corner of the panel.
 * The conversation is kept in this browser (localStorage); every question goes to /nexora/api/ai/chat,
 * which adds the system prompt, the open server and (if asked) the end of its log, and calls the AI service.
 */

interface Msg {
    role: 'user' | 'assistant';
    content: string;
    at: number;
    /** The server the question was about (shown as a small chip). */
    server?: string;
    log?: boolean;
    error?: boolean;
}

interface Status {
    used: number;
    limit: number;
    unlimited: boolean;
    blocked: string | null;
}

interface ChatReply extends Omit<Status, 'blocked'> {
    reply: string;
    logAttached: boolean;
}

const MAX_KEEP = 40;
const storeKey = () => `nexora:ai:${getNexoraConfig().me?.username ?? 'me'}`;

function load(): Msg[] {
    try {
        const raw = JSON.parse(localStorage.getItem(storeKey()) || '[]');
        return Array.isArray(raw) ? raw.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').slice(-MAX_KEEP) : [];
    } catch {
        return [];
    }
}

function save(list: Msg[]) {
    try {
        localStorage.setItem(storeKey(), JSON.stringify(list.filter((m) => !m.error).slice(-MAX_KEEP)));
    } catch {
        // Private mode / storage full: the chat still works for this page.
    }
}

function copy(text: string) {
    return navigator.clipboard?.writeText(text).then(() => true, () => false) ?? Promise.resolve(false);
}

/** A code block of an answer, with a copy button. */
function Code({ lang, code }: { lang: string; code: string }) {
    const [done, setDone] = useState(false);
    return (
        <div className={'nx-bot-code'}>
            <div className={'nx-bot-code-bar'}>
                <span>{lang || 'code'}</span>
                <button type={'button'} onClick={() => copy(code).then((ok) => { if (ok) { setDone(true); setTimeout(() => setDone(false), 1400); } })}>
                    <Fa icon={done ? 'check' : 'copy'} /> {done ? 'Copied' : 'Copy'}
                </button>
            </div>
            <pre><code>{code}</code></pre>
        </div>
    );
}

/** Answer text: code blocks get a copy button, the rest is rendered like forum posts (bold, lists, quotes, links). */
function Answer({ text }: { text: string }) {
    const parts = useMemo(() => text.replace(/\r\n/g, '\n').split(/```/), [text]);
    return (
        <div className={'nx-bot-answer'}>
            {parts.map((part, i) => {
                if (i % 2 === 0) return part.trim() ? <ForumText key={i} text={part.replace(/^#{1,6}\s+(.*)$/gm, '**$1**')} /> : null;
                const nl = part.indexOf('\n');
                const lang = nl > -1 ? part.slice(0, nl).trim() : '';
                const ok = /^[\w+#.-]{0,20}$/.test(lang);
                return <Code key={i} lang={ok ? lang : ''} code={(ok && nl > -1 ? part.slice(nl + 1) : part).replace(/\n$/, '')} />;
            })}
        </div>
    );
}

function Mark({ size = 18 }: { size?: number }) {
    const ai = getNexoraConfig().ai;
    if (ai?.avatar) return <img className={'nx-bot-avatar'} src={ai.avatar} alt={''} style={{ width: size + 14, height: size + 14 }} />;
    return (
        <span className={'nx-bot-mark'} style={{ width: size + 14, height: size + 14, fontSize: size * 0.8 }}>
            <Fa icon={'wand-magic-sparkles'} />
        </span>
    );
}

function Typing() {
    return (
        <div className={'nx-bot-row is-ai'}>
            <Mark size={14} />
            <div className={'nx-bot-bubble is-typing'} aria-label={'Typing'}>
                <i />
                <i />
                <i />
            </div>
        </div>
    );
}

export default function AiAssistant() {
    // 1.8.22: hidden for roles without "AI Assistant" (Admin -> Roles).
    const ai = canRole('ai.use') ? getNexoraConfig().ai : null;
    const serverId = useServerId();
    const server = useServerDetails(ai?.server ? serverId : null).data;
    const [open, setOpen] = useState(false);
    const [list, setList] = useState<Msg[]>(() => (ai ? load() : []));
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState<Status | null>(null);
    const [useServer, setUseServer] = useState(true);
    const [attachLog, setAttachLog] = useState(false);
    const [copied, setCopied] = useState<number | null>(null);
    const scroller = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLTextAreaElement>(null);

    const refresh = useCallback(() => request<Status>('GET', '/nexora/api/ai').then(setStatus).catch(() => undefined), []);
    useEffect(() => {
        if (open && !status) refresh();
    }, [open, status, refresh]);
    useEffect(() => save(list), [list]);
    useEffect(() => setAttachLog(false), [serverId]);
    // New answer: show its beginning (long answers are read from the top). Otherwise stay at the bottom.
    useLayoutEffect(() => {
        const box = scroller.current;
        if (!open || !box) return;
        const last = list[list.length - 1];
        const rows = box.querySelectorAll<HTMLElement>('.nx-bot-row');
        const row = rows[rows.length - 1];
        if (!busy && last?.role === 'assistant' && row && row.offsetHeight > box.clientHeight * 0.6) {
            box.scrollTo({ top: row.offsetTop - 12, behavior: 'smooth' });
        } else {
            box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
        }
    }, [open, list, busy]);
    useEffect(() => {
        if (!open) return;
        const t = setTimeout(() => input.current?.focus(), 120);
        const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
        window.addEventListener('keydown', key);
        return () => {
            clearTimeout(t);
            window.removeEventListener('keydown', key);
        };
    }, [open]);
    // Grow the text box with its content (up to 6 lines).
    useLayoutEffect(() => {
        const el = input.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
    }, [text, open]);

    if (!ai) return null;

    const inServer = Boolean(ai.server && serverId);
    const serverName = server?.name ?? '';
    const left = status ? (status.unlimited ? null : Math.max(0, status.limit - status.used)) : null;
    const blocked = status?.blocked ?? null;

    const send = (raw: string, base: Msg[] = list, forceLog = false) => {
        const q = raw.trim();
        if (!q || busy || blocked) return;
        const withServer = inServer && (useServer || forceLog);
        const withLog = withServer && Boolean(ai.logs) && (attachLog || forceLog);
        const msg: Msg = { role: 'user', content: q, at: Date.now(), server: withServer ? serverName || serverId || '' : undefined, log: withLog };
        const next = [...base.filter((m) => !m.error), msg];
        setList(next);
        setText('');
        setBusy(true);
        request<ChatReply>('POST', '/nexora/api/ai/chat', {
            messages: next.map((m) => ({ role: m.role, content: m.content })),
            server: withServer ? serverId : null,
            log: withLog,
        })
            .then((r) => {
                setList((cur) => [...cur, { role: 'assistant', content: r.reply, at: Date.now() }]);
                setStatus({ used: r.used, limit: r.limit, unlimited: r.unlimited, blocked: !r.unlimited && r.used >= r.limit ? `You used all ${r.limit} messages for today. The assistant is back tomorrow.` : null });
                setAttachLog(false);
            })
            .catch((e: unknown) => {
                setList((cur) => [...cur, { role: 'assistant', content: e instanceof Error ? e.message : 'Something went wrong.', at: Date.now(), error: true }]);
                refresh();
            })
            .finally(() => setBusy(false));
    };

    const retry = () => {
        const lastUser = [...list].reverse().find((m) => m.role === 'user');
        if (!lastUser) return;
        send(lastUser.content, list.slice(0, list.lastIndexOf(lastUser)));
    };

    const onKey = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send(text);
        }
    };

    const suggestions = [...(inServer && ai.logs ? ['Explain my server log'] : []), ...ai.suggestions].slice(0, 6);
    const style = { ['--ai' as string]: ai.color } as CSSProperties;

    return (
        <div className={'nx-bot'} data-side={ai.position} data-open={open ? '' : undefined} style={style}>
            {open && (
                <section className={'nx-bot-panel'} role={'dialog'} aria-label={ai.name}>
                    <header className={'nx-bot-head'}>
                        <Mark size={18} />
                        <div className={'nx-bot-head-text'}>
                            <strong>{ai.name}</strong>
                            <small>
                                <i className={'nx-bot-dot'} /> {left === null ? 'Online · servers, games & the panel' : `${left} ${left === 1 ? 'message' : 'messages'} left today`}
                            </small>
                        </div>
                        {list.length > 0 && (
                            <button type={'button'} className={'nx-bot-icon'} title={'New chat'} onClick={() => setList([])} disabled={busy}>
                                <Fa icon={'pen-to-square'} />
                            </button>
                        )}
                        <button type={'button'} className={'nx-bot-icon'} title={'Close'} onClick={() => setOpen(false)}>
                            <Fa icon={'xmark'} />
                        </button>
                    </header>

                    <div className={'nx-bot-body'} ref={scroller}>
                        <div className={'nx-bot-row is-ai'}>
                            <Mark size={14} />
                            <div className={'nx-bot-bubble'}>{ai.welcome || 'Hi! How can I help with your server?'}</div>
                        </div>
                        {list.length === 0 && suggestions.length > 0 && !blocked && (
                            <div className={'nx-bot-suggest'}>
                                {suggestions.map((s) => (
                                    <button
                                        key={s}
                                        type={'button'}
                                        onClick={() => {
                                            if (s === 'Explain my server log') {
                                                setUseServer(true);
                                                send('Look at the end of my server log. Is something wrong, and how do I fix it?', list, true);
                                                return;
                                            }
                                            send(s);
                                        }}
                                    >
                                        {s === 'Explain my server log' ? <Fa icon={'file-lines'} /> : <Fa icon={'comment-dots'} />} {s}
                                    </button>
                                ))}
                            </div>
                        )}
                        {list.map((m, i) => (
                            <Fragment key={`${m.at}-${i}`}>
                                {m.role === 'user' ? (
                                    <div className={'nx-bot-row is-me'}>
                                        <div className={'nx-bot-bubble is-me'}>
                                            {m.content}
                                            {(m.server || m.log) && (
                                                <span className={'nx-bot-ctx'}>
                                                    {m.server && <span><Fa icon={'server'} /> {m.server}</span>}
                                                    {m.log && <span><Fa icon={'paperclip'} /> log</span>}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <div className={'nx-bot-row is-ai'}>
                                        <Mark size={14} />
                                        {m.error ? (
                                            <div className={'nx-bot-bubble is-error'}>
                                                <span><Fa icon={'triangle-exclamation'} /> {m.content}</span>
                                                {!blocked && (
                                                    <button type={'button'} onClick={retry}><Fa icon={'rotate-right'} /> Try again</button>
                                                )}
                                            </div>
                                        ) : (
                                            <div className={'nx-bot-bubble'}>
                                                <Answer text={m.content} />
                                                <button
                                                    type={'button'}
                                                    className={'nx-bot-copy'}
                                                    onClick={() => copy(m.content).then((ok) => { if (ok) { setCopied(i); setTimeout(() => setCopied(null), 1400); } })}
                                                    title={'Copy answer'}
                                                >
                                                    <Fa icon={copied === i ? 'check' : 'copy'} />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </Fragment>
                        ))}
                        {busy && <Typing />}
                    </div>

                    {blocked ? (
                        <div className={'nx-bot-blocked'}>
                            <Fa icon={'circle-info'} /> <span>{blocked}</span>
                        </div>
                    ) : (
                        <form
                            className={'nx-bot-input'}
                            onSubmit={(e) => {
                                e.preventDefault();
                                send(text);
                            }}
                        >
                            {inServer && (
                                <div className={'nx-bot-context'}>
                                    <button type={'button'} className={useServer ? 'on' : ''} onClick={() => setUseServer(!useServer)} title={'Send the game, software and limits of this server with the question'}>
                                        <Fa icon={useServer ? 'circle-check' : 'circle'} /> <span>{serverName || 'This server'}</span>
                                    </button>
                                    {ai.logs && useServer && (
                                        <button type={'button'} className={attachLog ? 'on' : ''} onClick={() => setAttachLog(!attachLog)} title={'Send the end of the server log (IP addresses and passwords are removed)'}>
                                            <Fa icon={'paperclip'} /> <span>Attach log</span>
                                        </button>
                                    )}
                                </div>
                            )}
                            <div className={'nx-bot-box'}>
                                <textarea
                                    ref={input}
                                    value={text}
                                    rows={1}
                                    maxLength={4000}
                                    placeholder={inServer ? 'Ask about this server, or paste an error…' : 'Ask about your servers, Minecraft, plugins…'}
                                    onChange={(e) => setText(e.target.value)}
                                    onKeyDown={onKey}
                                />
                                <button type={'submit'} className={'nx-bot-send'} disabled={!text.trim() || busy} aria-label={'Send'}>
                                    <Fa icon={busy ? 'circle-notch' : 'arrow-up'} className={busy ? 'fa-spin' : undefined} />
                                </button>
                            </div>
                            <p className={'nx-bot-foot'}>
                                <span>AI can make mistakes. Make a backup before big changes.</span>
                                {ai.tickets && <a href={'/?tickets=new'}><Fa icon={'life-ring'} /> Talk to a human</a>}
                            </p>
                        </form>
                    )}
                </section>
            )}
            <button type={'button'} className={'nx-bot-fab'} onClick={() => setOpen(!open)} aria-label={open ? 'Close the assistant' : `Open ${ai.name}`} title={ai.name}>
                {open ? <Fa icon={'chevron-down'} /> : ai.avatar ? <img src={ai.avatar} alt={''} /> : <Fa icon={'wand-magic-sparkles'} />}
            </button>
        </div>
    );
}
