/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:0be852dcb3
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useCurrentUser } from '@/api/account/queries';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import PageHeader from '@/nexora/PageHeader';
import { getNexoraConfig } from '@/nexora/config';
import { Btn, Card, Empty, Skeleton, errorText, fullDate, relTime } from '@/nexora/server/ui';
import type { TicketDetail, TicketList, TicketRow } from '@/nexora/tickets/api';
import {
    closeTicket, createTicket, deleteTicket, getTicket, listTickets, rateTicket, reopenTicket, replyTicket, ticketServers,
} from '@/nexora/tickets/api';
import { goQuery, queryParams } from '@/nexora/query';

/*
 * Ticket System (Theme Editor → Addons → Ticket System). One page, three views, chosen by the URL:
 *   /?tickets=1            the list      /?tickets=new   the new ticket form      /?tickets=1&t=12   one ticket
 *   (1.61.0: older links /?tickets=12 still open ticket 12; "1" alone is always the list.)
 *   &scope=all             admins: every ticket instead of their own
 */

const STATUS: Record<string, { label: string; icon: string }> = {
    open: { label: 'Open', icon: 'circle-dot' },
    answered: { label: 'Answered', icon: 'comment-dots' },
    closed: { label: 'Closed', icon: 'circle-check' },
};
const PRIORITY: Record<string, string> = { low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent' };
const CATEGORY: Record<string, string> = { technical: 'Technical problem', billing: 'Billing', account: 'Account', other: 'Other' };

function Stars({ value, onChange, size = 20 }: { value: number; onChange?: (v: number) => void; size?: number }) {
    const [hover, setHover] = useState(0);
    const shown = hover || value;
    return (
        <span className={'nx-stars' + (onChange ? ' is-input' : '')} style={{ fontSize: size }} onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) =>
                onChange ? (
                    <button key={n} type={'button'} className={n <= shown ? 'on' : ''} onMouseEnter={() => setHover(n)} onClick={() => onChange(n)} aria-label={`${n} / 5`}>
                        <Fa icon={'star'} />
                    </button>
                ) : (
                    <i key={n} className={n <= value ? 'on' : ''}>
                        <Fa icon={'star'} />
                    </i>
                )
            )}
        </span>
    );
}

function StatusBadge({ status }: { status: string }) {
    const s = STATUS[status] ?? STATUS.open;
    return (
        <span className={'nx-tk-badge'} data-status={status}>
            <Fa icon={s.icon} /> {s.label}
        </span>
    );
}

/** Picture picker with previews. */
function Pictures({ files, onChange, max }: { files: File[]; onChange: (f: File[]) => void; max: number }) {
    const input = useRef<HTMLInputElement>(null);
    const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
    useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
    const add = (list: FileList | null) => {
        if (!list) return;
        const next = [...files];
        for (const f of Array.from(list)) {
            if (!/^image\/(png|jpe?g|webp|gif)$/.test(f.type)) {
                toast.error(`${f.name}: only PNG, JPG, WEBP or GIF.`);
                continue;
            }
            if (f.size > 4 * 1024 * 1024) {
                toast.error(`${f.name} is larger than 4 MB.`);
                continue;
            }
            if (next.length >= max) {
                toast.error(`At most ${max} pictures.`);
                break;
            }
            next.push(f);
        }
        onChange(next);
        if (input.current) input.current.value = '';
    };
    return (
        <div className={'nx-tk-pics'}>
            {urls.map((u, i) => (
                <span key={u} className={'nx-tk-pic'}>
                    <img src={u} alt={''} />
                    <button type={'button'} onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label={'Remove'}>
                        <Fa icon={'xmark'} />
                    </button>
                </span>
            ))}
            {files.length < max && (
                <button type={'button'} className={'nx-tk-add'} onClick={() => input.current?.click()}>
                    <Fa icon={'image'} /> <span>Add picture</span>
                </button>
            )}
            <input ref={input} type={'file'} accept={'image/png,image/jpeg,image/webp,image/gif'} multiple hidden onChange={(e) => add(e.target.files)} />
        </div>
    );
}

/* ------------------------------------------------------------------ list */
function ListView({ scope, go, canAll }: { scope: 'mine' | 'all'; go: (p: Record<string, string>) => void; canAll: boolean }) {
    const [status, setStatus] = useState('');
    const [q, setQ] = useState('');
    const [data, setData] = useState<TicketList | null>(null);
    const [error, setError] = useState<unknown>(null);

    const load = useCallback(() => {
        listTickets(scope, status, q).then((d) => { setData(d); setError(null); }).catch(setError);
    }, [scope, status, q]);
    useEffect(() => {
        const t = setTimeout(load, q ? 250 : 0);
        return () => clearTimeout(t);
    }, [load, q]);
    useEffect(() => {
        const t = setInterval(load, 20000);
        return () => clearInterval(t);
    }, [load]);

    const all = scope === 'all';
    return (
        <>
            <PageHeader
                icon={'life-ring'}
                title={all ? 'All Tickets' : 'Support Tickets'}
                description={all ? 'Every ticket of every user. Open one to answer it.' : 'Problems with a server? Open a ticket and our team helps you.'}
                actions={
                    <>
                        {canAll && (
                            <div className={'nx-tk-seg'}>
                                <button type={'button'} className={!all ? 'on' : ''} onClick={() => go({ tickets: '1' })}>Mine</button>
                                <button type={'button'} className={all ? 'on' : ''} onClick={() => go({ tickets: '1', scope: 'all' })}>All</button>
                            </div>
                        )}
                        <Btn primary icon={'plus'} onClick={() => go({ tickets: 'new' })}>New ticket</Btn>
                    </>
                }
            />
            <div className={'nx-tk-stats'}>
                {(['open', 'answered', 'closed'] as const).map((s) => (
                    <button key={s} type={'button'} className={'nx-tk-stat' + (status === s ? ' on' : '')} data-status={s} onClick={() => setStatus(status === s ? '' : s)}>
                        <Fa icon={STATUS[s].icon} />
                        <b>{data ? data.counts[s] : '–'}</b>
                        <span>{STATUS[s].label}</span>
                    </button>
                ))}
                <div className={'nx-tk-stat is-rating'}>
                    <Fa icon={'star'} />
                    <b>{data?.rating ? data.rating.toFixed(1) : '–'}</b>
                    <span>{all ? 'Average rating' : 'Your ratings'}</span>
                </div>
            </div>
            <Card>
                <div className={'nx-tk-toolbar'}>
                    <label className={'nx-tk-search'}>
                        <Fa icon={'magnifying-glass'} />
                        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={all ? 'Search subject, user or server…' : 'Search your tickets…'} />
                    </label>
                    {status && <Btn onClick={() => setStatus('')} icon={'xmark'}>Clear filter</Btn>}
                </div>
                {error ? (
                    <Empty icon={'triangle-exclamation'} title={'Could not load tickets'} text={errorText(error)}><Btn onClick={load}>Retry</Btn></Empty>
                ) : !data ? (
                    <Skeleton rows={4} />
                ) : data.tickets.length === 0 ? (
                    <Empty icon={'inbox'} title={q || status ? 'No tickets match' : 'No tickets yet'} text={q || status ? 'Try another search or filter.' : 'Open one if something does not work.'}>
                        {!q && !status && <Btn primary icon={'plus'} onClick={() => go({ tickets: 'new' })}>New ticket</Btn>}
                    </Empty>
                ) : (
                    <ul className={'nx-tk-list'}>
                        {data.tickets.map((t) => <Row key={t.id} t={t} all={all} onOpen={() => go({ tickets: '1', t: String(t.id), ...(all ? { scope: 'all' } : {}) })} />)}
                    </ul>
                )}
            </Card>
        </>
    );
}

function Row({ t, all, onOpen }: { t: TicketRow; all: boolean; onOpen: () => void }) {
    const waiting = all ? t.status === 'open' : t.status === 'answered';
    return (
        <li>
            <button type={'button'} className={'nx-tk-row'} data-status={t.status} onClick={onOpen}>
                <span className={'nx-tk-ico'}><Fa icon={STATUS[t.status]?.icon ?? 'circle-dot'} /></span>
                <span className={'nx-tk-main'}>
                    <strong>{t.subject}{waiting && <em className={'nx-tk-new'}>{all ? 'Needs reply' : 'New reply'}</em>}</strong>
                    <span className={'nx-tk-meta'}>
                        <span>#{t.id}</span>
                        {all && t.user && <span><Fa icon={'user'} /> {t.user}</span>}
                        {t.server && <span><Fa icon={'server'} /> {t.server.name}</span>}
                        <span>{CATEGORY[t.category] ?? t.category}</span>
                        <span data-priority={t.priority}>{PRIORITY[t.priority] ?? t.priority}</span>
                        <span>{relTime(t.updated_at)}</span>
                    </span>
                </span>
                {t.rating ? <Stars value={t.rating} size={13} /> : null}
                <StatusBadge status={t.status} />
                <Fa icon={'chevron-right'} className={'nx-tk-go'} />
            </button>
        </li>
    );
}

/* ------------------------------------------------------------------ new */
function NewView({ go }: { go: (p: Record<string, string>) => void }) {
    const cfg = getNexoraConfig().tickets;
    const [servers, setServers] = useState<{ id: string; name: string }[] | null>(null);
    const [server, setServer] = useState('');
    const [category, setCategory] = useState('technical');
    const [priority, setPriority] = useState('normal');
    const [subject, setSubject] = useState('');
    const [message, setMessage] = useState('');
    const [files, setFiles] = useState<File[]>([]);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        ticketServers().then((d) => setServers(d.servers)).catch((e) => { toast.error(errorText(e)); setServers([]); });
    }, []);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (cfg?.requireServer && !server) return void toast.error('Pick the server this ticket is about.');
        setBusy(true);
        try {
            const r = await createTicket({ subject, message, category, priority, server }, files);
            toast.success('Ticket opened. We will reply as soon as possible.');
            go({ tickets: '1', t: String(r.id) });
        } catch (err) {
            toast.error(errorText(err));
            setBusy(false);
        }
    };

    return (
        <>
            <PageHeader icon={'ticket'} title={'New ticket'} description={cfg?.intro || 'Describe the problem and our team will help you.'}
                actions={<Btn icon={'arrow-left'} onClick={() => go({ tickets: '1' })}>Back</Btn>} />
            <Card>
                <form className={'nx-tk-form'} onSubmit={submit}>
                    <label className={'nx-tk-f wide'}>
                        <span>Server{cfg?.requireServer ? ' *' : ''}</span>
                        <select value={server} onChange={(e) => setServer(e.target.value)} disabled={!servers}>
                            <option value={''}>{servers ? (servers.length ? 'Select a server…' : 'You have no servers') : 'Loading…'}</option>
                            {servers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                    </label>
                    <label className={'nx-tk-f'}>
                        <span>Category</span>
                        <select value={category} onChange={(e) => setCategory(e.target.value)}>
                            {Object.entries(CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                    </label>
                    <label className={'nx-tk-f'}>
                        <span>Priority</span>
                        <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                            {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                    </label>
                    <label className={'nx-tk-f wide'}>
                        <span>Problem *</span>
                        <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} required minLength={3} placeholder={'e.g. The server crashes when it starts'} />
                    </label>
                    <label className={'nx-tk-f wide'}>
                        <span>Description *</span>
                        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={7} required minLength={5} maxLength={5000}
                            placeholder={'What happens? When did it start? What did you already try? Paste error messages from the console.'} />
                    </label>
                    {cfg?.images && (
                        <div className={'nx-tk-f wide'}>
                            <span>Pictures <small>(optional, up to {cfg.maxImages})</small></span>
                            <Pictures files={files} onChange={setFiles} max={cfg.maxImages} />
                        </div>
                    )}
                    <div className={'nx-tk-actions wide'}>
                        <Btn onClick={() => go({ tickets: '1' })} type={'button'}>Cancel</Btn>
                        <Btn primary busy={busy} type={'submit'} icon={'paper-plane'}>Open ticket</Btn>
                    </div>
                </form>
            </Card>
        </>
    );
}

/* --------------------------------------------------------------- one ticket */
function ThreadView({ id, go, scope }: { id: number; go: (p: Record<string, string>) => void; scope: string }) {
    const cfg = getNexoraConfig().tickets;
    const [data, setData] = useState<TicketDetail | null>(null);
    const [error, setError] = useState<unknown>(null);
    const [message, setMessage] = useState('');
    const [files, setFiles] = useState<File[]>([]);
    const [busy, setBusy] = useState('');
    const [stars, setStars] = useState(0);
    const [comment, setComment] = useState('');
    const end = useRef<HTMLDivElement>(null);
    const count = useRef(0);

    const load = useCallback(() => {
        getTicket(id).then((d) => { setData(d); setError(null); }).catch(setError);
    }, [id]);
    useEffect(() => {
        load();
        const t = setInterval(load, 12000);
        return () => clearInterval(t);
    }, [load]);
    useEffect(() => {
        if (data && data.messages.length !== count.current) {
            count.current = data.messages.length;
            end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
    }, [data]);

    const back = () => go(scope === 'all' ? { tickets: '1', scope: 'all' } : { tickets: '1' });
    const run = async (name: string, fn: () => Promise<unknown>, ok?: string) => {
        setBusy(name);
        try {
            await fn();
            if (ok) toast.success(ok);
            load();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy('');
        }
    };

    if (error) return <Empty icon={'triangle-exclamation'} title={'Ticket not found'} text={errorText(error)}><Btn onClick={back}>Back to tickets</Btn></Empty>;
    if (!data) return <Skeleton rows={5} />;

    const { ticket, messages, staff, owner } = data;
    const closed = ticket.status === 'closed';
    const canRate = Boolean(cfg?.rating) && owner && closed && !ticket.rating;

    const send = async (e: FormEvent) => {
        e.preventDefault();
        if (!message.trim()) return;
        await run('reply', async () => {
            await replyTicket(id, message, files);
            setMessage('');
            setFiles([]);
        });
    };

    return (
        <>
            <PageHeader
                icon={'ticket'}
                eyebrow={`Ticket #${ticket.id}`}
                title={ticket.subject}
                description={
                    <span className={'nx-tk-meta'}>
                        <StatusBadge status={ticket.status} />
                        {staff && ticket.user && <span><Fa icon={'user'} /> {ticket.user}</span>}
                        {ticket.server && <span><Fa icon={'server'} /> {ticket.server.name}</span>}
                        <span>{CATEGORY[ticket.category] ?? ticket.category}</span>
                        <span data-priority={ticket.priority}>{PRIORITY[ticket.priority] ?? ticket.priority}</span>
                        <span title={fullDate(ticket.created_at)}>opened {relTime(ticket.created_at)}</span>
                    </span>
                }
                actions={
                    <>
                        <Btn icon={'arrow-left'} onClick={back}>Back</Btn>
                        {!closed && <Btn icon={'lock'} busy={busy === 'close'} onClick={() => run('close', () => closeTicket(id), 'Ticket closed.')}>Close</Btn>}
                        {closed && (staff || !ticket.rating) && <Btn icon={'lock-open'} busy={busy === 'reopen'} onClick={() => run('reopen', () => reopenTicket(id), 'Ticket reopened.')}>Reopen</Btn>}
                        {staff && <Btn danger icon={'trash'} busy={busy === 'delete'} onClick={() => { if (window.confirm('Delete this ticket for good?')) void run('delete', async () => { await deleteTicket(id); back(); }); }}>Delete</Btn>}
                    </>
                }
            />

            <div className={'nx-tk-thread'}>
                {messages.map((m) => (
                    <article key={m.id} className={'nx-tk-msg' + (m.staff ? ' is-staff' : '') + (m.mine ? ' is-mine' : '')}>
                        <span className={'nx-tk-av'}><Fa icon={m.staff ? 'headset' : 'user'} /></span>
                        <div className={'nx-tk-bubble'}>
                            <header>
                                <b>{m.author || 'User'}</b>
                                {m.staff && <em>Staff</em>}
                                <time title={fullDate(m.created_at)}>{relTime(m.created_at)}</time>
                            </header>
                            <p>{m.body}</p>
                            {m.images.length > 0 && (
                                <div className={'nx-tk-imgs'}>
                                    {m.images.map((src) => (
                                        <a key={src} href={src} target={'_blank'} rel={'noopener noreferrer'}><img src={src} alt={'Attachment'} loading={'lazy'} /></a>
                                    ))}
                                </div>
                            )}
                        </div>
                    </article>
                ))}
                <div ref={end} />
            </div>

            {canRate && (
                <Card className={'nx-tk-rate'}>
                    <h3><Fa icon={'star'} /> How was the help?</h3>
                    <p>Your ticket is closed. Rate the support you got, it helps us improve.</p>
                    <Stars value={stars} onChange={setStars} size={30} />
                    <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={1000} placeholder={'Optional comment…'} />
                    <Btn primary icon={'check'} busy={busy === 'rate'} disabled={!stars} onClick={() => run('rate', () => rateTicket(id, stars, comment), 'Thanks for your rating!')}>Send rating</Btn>
                </Card>
            )}
            {closed && ticket.rating ? (
                <Card className={'nx-tk-rate is-done'}>
                    <h3>{owner ? 'Your rating' : 'Rating from the user'}</h3>
                    <Stars value={ticket.rating} size={24} />
                    {ticket.rating_comment && <p className={'quote'}>“{ticket.rating_comment}”</p>}
                </Card>
            ) : null}

            {!closed ? (
                <Card>
                    <form className={'nx-tk-reply'} onSubmit={send}>
                        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={5000} placeholder={staff && !owner ? 'Write a reply to the user…' : 'Write a message…'} />
                        {cfg?.images && <Pictures files={files} onChange={setFiles} max={cfg.maxImages} />}
                        <div className={'nx-tk-actions'}>
                            <Btn primary type={'submit'} icon={'paper-plane'} busy={busy === 'reply'} disabled={!message.trim()}>Send</Btn>
                        </div>
                    </form>
                </Card>
            ) : !canRate && !ticket.rating ? (
                <p className={'nx-tk-closed'}><Fa icon={'lock'} /> This ticket is closed.</p>
            ) : null}
        </>
    );
}

/* ------------------------------------------------------------------- page */
export default function TicketsPage() {
    const navigate = useNavigate();
    const params = queryParams();
    const view = params.get('tickets') ?? '1';
    // One ticket: /?tickets=1&t=12, or the older /?tickets=12 (but "1" alone is the list, never ticket 1).
    const ticketId = /^\d+$/.test(params.get('t') ?? '') ? params.get('t') ?? '' : /^\d+$/.test(view) && view !== '1' ? view : '';
    const scopeParam = params.get('scope') ?? '';
    const staff = Boolean(useCurrentUser()?.rootAdmin);

    const go = useCallback((p: Record<string, string>) => {
        goQuery(navigate as never, p);
    }, [navigate]);

    useEffect(() => { document.title = 'Support Tickets'; }, []);

    const scope: 'mine' | 'all' = scopeParam === 'all' ? 'all' : 'mine';

    return (
        <div className={'nx-page nx-tickets'}>
            {view === 'new' ? (
                <NewView go={go} />
            ) : ticketId ? (
                <ThreadView key={ticketId} id={Number(ticketId)} go={go} scope={scope} />
            ) : (
                <ListView scope={scope} go={go} canAll={staff || scope === 'all'} />
            )}
        </div>
    );
}
