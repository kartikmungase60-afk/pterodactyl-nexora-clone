/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:45b981dd72
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useLocation, useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import PageHeader from '@/nexora/PageHeader';
import { askConfirm, askText } from '@/nexora/dialog';
import { Btn, Empty, Kebab, Modal, Pager, Skeleton, errorText, fullDate } from '@/nexora/server/ui';
import type { ForumCategory, ForumHome, ForumPost, ThreadDetail, ThreadFilter, ThreadList, ThreadRow, ThreadSort } from '@/nexora/forum/api';
import {
    createThread, deletePost, deleteThread, editPost, editThread, getForum, getThread, listThreads, moderateThread, replyThread, reportContent,
    setSolution, toggleLike,
} from '@/nexora/forum/api';
import { AuthorName, Avatar, CategoryChip, Composer, ForumText, Gallery, VerifiedBadge, ago, compact, usePictures } from '@/nexora/forum/parts';
import { goQuery, queryParams } from '@/nexora/query';

/*
 * Community Forum (Theme Editor -> Addons -> Community Forum). One page, the URL picks the view:
 *   /?forum=1                 categories, latest threads, top helpers
 *   /?forum=1&c=<slug>        threads of a category
 *   /?forum=1&t=<id>          a thread with its replies
 *   /?forum=new[&c=<slug>]    start a thread
 */

type Go = (p: Record<string, string>) => void;

/* The forum overview (categories, settings, who I am) is needed by every view: loaded once, refreshed after posting. */
let homeCache: ForumHome | null = null;
function useHome() {
    const [home, setHome] = useState<ForumHome | null>(homeCache);
    const [error, setError] = useState<unknown>(null);
    const load = useCallback(() => {
        getForum()
            .then((d) => {
                homeCache = d;
                setHome(d);
                setError(null);
            })
            .catch(setError);
    }, []);
    useEffect(load, [load]);
    return { home, error, reload: load };
}

function Stat({ icon, label, value, tone }: { icon: string; label: string; value: ReactNode; tone?: string }) {
    return (
        <div className={'nx-fr-stat'} style={tone ? { ['--c' as string]: tone } : undefined}>
            <span className={'nx-fr-stat-ic'}><Fa icon={icon} /></span>
            <span>
                <strong>{value}</strong>
                <small>{label}</small>
            </span>
        </div>
    );
}

function StatusChips({ t }: { t: { pinned: boolean; locked: boolean; solved: boolean } }) {
    return (
        <>
            {t.solved && <span className={'nx-fr-chip is-solved'}><Fa icon={'circle-check'} /> Solved</span>}
            {t.pinned && <span className={'nx-fr-chip is-pinned'}><Fa icon={'thumbtack'} /> Pinned</span>}
            {t.locked && <span className={'nx-fr-chip is-locked'}><Fa icon={'lock'} /> Locked</span>}
        </>
    );
}

/* ------------------------------------------------------------------ thread list */

function ThreadItem({ t, go, showCategory }: { t: ThreadRow; go: Go; showCategory: boolean }) {
    return (
        <a
            className={'nx-fr-row' + (t.pinned ? ' is-pinned' : '') + (t.solved ? ' is-solved' : '')}
            href={`/?forum=1&t=${t.id}`}
            onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                go({ forum: '1', t: String(t.id) });
            }}
        >
            <Avatar user={t.author} size={40} />
            <span className={'nx-fr-row-main'}>
                <span className={'nx-fr-row-title'}>
                    {t.pinned && <Fa icon={'thumbtack'} className={'is-pin'} />}
                    {t.locked && <Fa icon={'lock'} className={'is-lock'} />}
                    <strong>{t.title}</strong>
                    {t.solved && <span className={'nx-fr-chip is-solved is-sm'}><Fa icon={'check'} /> Solved</span>}
                </span>
                {t.excerpt && <span className={'nx-fr-row-excerpt'}>{t.excerpt}</span>}
                <span className={'nx-fr-row-meta'}>
                    {showCategory && <CategoryChip c={t.category} />}
                    <AuthorName user={t.author} small chips={false} />
                    <span>· {ago(t.createdAt)}</span>
                    {t.images > 0 && <span className={'nx-fr-muted'}><Fa icon={'image'} /> {t.images}</span>}
                </span>
            </span>
            <span className={'nx-fr-row-nums'}>
                <span title={'Replies'}><Fa icon={'comment'} /> {compact(t.replies)}</span>
                <span title={'Views'}><Fa icon={'eye'} /> {compact(t.views)}</span>
                {t.likes > 0 && <span title={'Helpful'}><Fa icon={'thumbs-up'} /> {compact(t.likes)}</span>}
            </span>
            <span className={'nx-fr-row-last'}>
                <Avatar user={t.lastUser} size={26} />
                <span>
                    <AuthorName user={t.lastUser} small chips={false} />
                    <small>{ago(t.lastPostAt)}</small>
                </span>
            </span>
        </a>
    );
}

const FILTERS: [ThreadFilter, string, string][] = [
    ['all', 'All', 'layer-group'],
    ['unsolved', 'Unsolved', 'circle-question'],
    ['solved', 'Solved', 'circle-check'],
    ['unanswered', 'No replies', 'comment-slash'],
    ['mine', 'My threads', 'user'],
];
const SORTS: [ThreadSort, string][] = [
    ['activity', 'Latest activity'],
    ['new', 'Newest'],
    ['replies', 'Most replies'],
    ['views', 'Most viewed'],
];

function ThreadBrowser({ category, go, title }: { category: string; go: Go; title?: ReactNode }) {
    const [filter, setFilter] = useState<ThreadFilter>('all');
    const [sort, setSort] = useState<ThreadSort>('activity');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const [data, setData] = useState<ThreadList | null>(null);
    const [error, setError] = useState<unknown>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => setPage(1), [filter, sort, q, category]);
    useEffect(() => {
        let alive = true;
        setBusy(true);
        const t = setTimeout(
            () =>
                listThreads({ category, q: q.trim(), filter, sort, page })
                    .then((d) => alive && (setData(d), setError(null)))
                    .catch((e) => alive && setError(e))
                    .finally(() => alive && setBusy(false)),
            q ? 260 : 0
        );
        return () => {
            alive = false;
            clearTimeout(t);
        };
    }, [category, q, filter, sort, page]);

    return (
        <section className={'nx-fr-card nx-fr-list'}>
            <div className={'nx-fr-list-head'}>
                {title && <h2>{title}</h2>}
                <label className={'nx-fr-search'}>
                    <Fa icon={busy && q ? 'circle-notch' : 'magnifying-glass'} className={busy && q ? 'fa-spin' : undefined} />
                    <input type={'search'} value={q} onChange={(e) => setQ(e.target.value)} placeholder={'Search threads and replies…'} />
                </label>
            </div>
            <div className={'nx-fr-list-tools'}>
                <div className={'nx-fr-filters'} role={'tablist'}>
                    {FILTERS.map(([k, label, icon]) => (
                        <button key={k} type={'button'} role={'tab'} aria-selected={filter === k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>
                            <Fa icon={icon} /> {label}
                        </button>
                    ))}
                </div>
                <label className={'nx-fr-sort'}>
                    <Fa icon={'arrow-down-wide-short'} />
                    <select value={sort} onChange={(e) => setSort(e.target.value as ThreadSort)}>
                        {SORTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                    </select>
                </label>
            </div>
            {error ? (
                <div className={'nx-fr-pad'}><Empty icon={'triangle-exclamation'} title={'Could not load the threads'} text={errorText(error)} /></div>
            ) : !data ? (
                <div className={'nx-fr-pad'}><Skeleton rows={5} /></div>
            ) : data.threads.length === 0 ? (
                <div className={'nx-fr-pad'}>
                    <Empty
                        icon={q ? 'magnifying-glass' : 'comments'}
                        title={q ? 'Nothing found' : filter === 'mine' ? 'You have not started a thread yet' : 'No threads here yet'}
                        text={q ? 'Try other words, or ask the community yourself.' : 'Be the first one: ask a question or share a tip.'}
                    >
                        <Btn primary icon={'pen-to-square'} onClick={() => go(category ? { forum: 'new', c: category } : { forum: 'new' })}>Start a thread</Btn>
                    </Empty>
                </div>
            ) : (
                <div className={'nx-fr-rows' + (busy ? ' is-busy' : '')}>
                    {data.threads.map((t) => <ThreadItem key={t.id} t={t} go={go} showCategory={!category} />)}
                </div>
            )}
            {data && data.pages > 1 && <Pager page={data.page} pages={data.pages} onPage={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}
        </section>
    );
}

/* ------------------------------------------------------------------ side cards */

function RulesCard({ rules }: { rules: string }) {
    const lines = rules.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return null;
    return (
        <section className={'nx-fr-card nx-fr-side'}>
            <h3><Fa icon={'scale-balanced'} /> Forum rules</h3>
            <ol className={'nx-fr-rules'}>
                {lines.map((l, i) => <li key={i}>{l.replace(/^[-*•\d.)\s]+/, '')}</li>)}
            </ol>
        </section>
    );
}

function HelpersCard({ helpers }: { helpers: ForumHome['helpers'] }) {
    if (!helpers.length) return null;
    return (
        <section className={'nx-fr-card nx-fr-side'}>
            <h3><Fa icon={'trophy'} /> Top helpers <small>last 30 days</small></h3>
            <ul className={'nx-fr-helpers'}>
                {helpers.map((h, i) => (
                    <li key={h.id}>
                        <span className={'nx-fr-rank'} data-rank={i + 1}>{i + 1}</span>
                        <Avatar user={h} size={30} />
                        <AuthorName user={h} small />
                        <small>{h.replies} {h.replies === 1 ? 'reply' : 'replies'}</small>
                    </li>
                ))}
            </ul>
        </section>
    );
}

function BlockedNote({ text }: { text: string | null }) {
    if (!text) return null;
    return (
        <div className={'nx-fr-blocked'}>
            <Fa icon={'ban'} />
            <span>{text}</span>
        </div>
    );
}

/* ------------------------------------------------------------------ home + category */

function CategoryCard({ c, go }: { c: ForumCategory; go: Go }) {
    return (
        <button type={'button'} className={'nx-fr-catcard'} style={{ ['--c' as string]: c.color }} onClick={() => go({ forum: '1', c: c.slug })}>
            <span className={'nx-fr-catcard-ic'}><Fa icon={c.icon || 'comments'} /></span>
            <span className={'nx-fr-catcard-body'}>
                <strong>
                    {c.name}
                    {c.staffOnly && <span className={'nx-fr-chip is-sm is-team'} title={'Only the team can start threads here'}><Fa icon={'shield-halved'} /> Team</span>}
                </strong>
                {c.description && <small>{c.description}</small>}
                {c.latest ? (
                    <span className={'nx-fr-catcard-last'}>
                        <Avatar user={c.latest.user} size={18} />
                        <em>{c.latest.title}</em>
                        <span>{ago(c.latest.at)}</span>
                    </span>
                ) : (
                    <span className={'nx-fr-catcard-last is-empty'}>No threads yet</span>
                )}
            </span>
            <span className={'nx-fr-catcard-nums'}>
                <span><strong>{compact(c.threads)}</strong><small>threads</small></span>
                <span><strong>{compact(c.posts)}</strong><small>posts</small></span>
            </span>
        </button>
    );
}

function HomeView({ home, go, category }: { home: ForumHome; go: Go; category: string }) {
    const s = home.settings;
    const cat = category ? home.categories.find((c) => c.slug === category) : null;
    const canStart = home.me.canPost && (!cat?.staffOnly || home.me.staff);
    const solvedPct = home.stats.threads ? Math.round((home.stats.solved / home.stats.threads) * 100) : 0;
    const newBtn = (
        <Btn primary icon={'pen-to-square'} disabled={!canStart} title={!home.me.canPost ? home.me.blocked ?? '' : undefined} onClick={() => go(cat ? { forum: 'new', c: cat.slug } : { forum: 'new' })}>
            New thread
        </Btn>
    );

    if (category && !cat) {
        return <Empty icon={'folder-open'} title={'This category does not exist'} text={'It may have been renamed or removed.'}><Btn icon={'arrow-left'} onClick={() => go({ forum: '1' })}>Back to the forum</Btn></Empty>;
    }

    return (
        <>
            {cat ? (
                <header className={'nx-fr-cathead'} style={{ ['--c' as string]: cat.color }}>
                    <button type={'button'} className={'nx-fr-back'} onClick={() => go({ forum: '1' })}><Fa icon={'arrow-left'} /> {s.title}</button>
                    <div className={'nx-fr-cathead-main'}>
                        <span className={'nx-fr-catcard-ic is-lg'}><Fa icon={cat.icon || 'comments'} /></span>
                        <div>
                            <h1>{cat.name}</h1>
                            {cat.description && <p>{cat.description}</p>}
                            <span className={'nx-fr-cathead-nums'}>
                                <span><Fa icon={'comments'} /> {cat.threads} threads</span>
                                <span><Fa icon={'circle-check'} /> {cat.solved} solved</span>
                                {cat.staffOnly && <span><Fa icon={'shield-halved'} /> Only the team can start threads</span>}
                            </span>
                        </div>
                        <div className={'nx-fr-cathead-act'}>{newBtn}</div>
                    </div>
                </header>
            ) : (
                <>
                    <PageHeader icon={'comments'} title={s.title} description={s.intro} actions={newBtn} />
                    <div className={'nx-fr-stats'}>
                        <Stat icon={'comments'} label={'Threads'} value={compact(home.stats.threads)} />
                        <Stat icon={'reply-all'} label={'Posts'} value={compact(home.stats.posts)} tone={'#38bdf8'} />
                        <Stat icon={'circle-check'} label={'Solved'} value={`${solvedPct}%`} tone={'#22c55e'} />
                        <Stat icon={'users'} label={'Members posting'} value={compact(home.stats.members)} tone={'#a855f7'} />
                        <Stat icon={'bolt'} label={'Posts today'} value={compact(home.stats.today)} tone={'#f59e0b'} />
                    </div>
                </>
            )}
            <BlockedNote text={home.me.blocked} />
            <div className={'nx-fr-layout'}>
                <div className={'nx-fr-main'}>
                    {!cat && (
                        <section className={'nx-fr-cats'}>
                            {home.categories.map((c) => <CategoryCard key={c.id} c={c} go={go} />)}
                        </section>
                    )}
                    <ThreadBrowser category={cat?.slug ?? ''} go={go} title={cat ? undefined : 'Latest threads'} />
                </div>
                <aside className={'nx-fr-aside'}>
                    <section className={'nx-fr-card nx-fr-side nx-fr-me'}>
                        <Avatar user={home.me} size={44} />
                        <div>
                            <AuthorName user={home.me} />
                            <small>{home.me.posts} {home.me.posts === 1 ? 'post' : 'posts'} in the forum</small>
                        </div>
                    </section>
                    <section className={'nx-fr-card nx-fr-side nx-fr-how'}>
                        <h3><Fa icon={'lightbulb'} /> Get help faster</h3>
                        <ul>
                            <li><Fa icon={'magnifying-glass'} /> Search first, many problems are already solved.</li>
                            <li><Fa icon={'heading'} /> A clear title: game, version and the error.</li>
                            <li><Fa icon={'file-code'} /> Paste logs in a code block, add screenshots.</li>
                            {s.solutions && <li><Fa icon={'circle-check'} /> Mark the reply that fixed it as the solution.</li>}
                        </ul>
                    </section>
                    <RulesCard rules={s.rules} />
                    <HelpersCard helpers={home.helpers} />
                </aside>
            </div>
        </>
    );
}

/* ------------------------------------------------------------------ new thread */

function NewView({ home, go, initial, onPosted }: { home: ForumHome; go: Go; initial: string; onPosted: () => void }) {
    const s = home.settings;
    const usable = home.categories.filter((c) => !c.staffOnly || home.me.staff);
    const [cat, setCat] = useState(usable.find((c) => c.slug === initial)?.slug ?? usable.find((c) => !c.staffOnly)?.slug ?? usable[0]?.slug ?? '');
    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [similar, setSimilar] = useState<ThreadRow[]>([]);
    const pics = usePictures(s.maxImages);

    // "Maybe already answered": threads with a similar title while the user types.
    useEffect(() => {
        const q = title.trim();
        if (q.length < 6) {
            setSimilar([]);
            return;
        }
        const t = setTimeout(() => listThreads({ q, sort: 'replies' }).then((d) => setSimilar(d.threads.slice(0, 5))).catch(() => setSimilar([])), 450);
        return () => clearTimeout(t);
    }, [title]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        if (!cat) return setError('Pick a category.');
        if (title.trim().length < 6) return setError('The title needs at least 6 characters, say what the problem is.');
        if (body.trim().length < 10) return setError('Describe the problem in a few more words.');
        setBusy(true);
        createThread(cat, title.trim(), body.trim(), pics.files)
            .then((r) => {
                toast.success('Your thread is live!');
                onPosted();
                go({ forum: '1', t: String(r.id) });
            })
            .catch((err) => setError(errorText(err)))
            .finally(() => setBusy(false));
    };

    if (!home.me.canPost) {
        return (
            <>
                <button type={'button'} className={'nx-fr-back'} onClick={() => go({ forum: '1' })}><Fa icon={'arrow-left'} /> {s.title}</button>
                <BlockedNote text={home.me.blocked} />
            </>
        );
    }

    return (
        <>
            <button type={'button'} className={'nx-fr-back'} onClick={() => go(initial ? { forum: '1', c: initial } : { forum: '1' })}><Fa icon={'arrow-left'} /> {s.title}</button>
            <PageHeader icon={'pen-to-square'} title={'Start a thread'} description={'Describe the problem well, and the community can help you much faster.'} />
            <div className={'nx-fr-layout'}>
                <form className={'nx-fr-main nx-fr-card nx-fr-form'} onSubmit={submit}>
                    <div className={'nx-fr-field'}>
                        <span className={'nx-fr-label'}>Category</span>
                        <div className={'nx-fr-catpick'}>
                            {usable.map((c) => (
                                <button key={c.id} type={'button'} className={cat === c.slug ? 'on' : ''} style={{ ['--c' as string]: c.color }} onClick={() => setCat(c.slug)}>
                                    <Fa icon={c.icon || 'comments'} /> {c.name}
                                </button>
                            ))}
                        </div>
                    </div>
                    <label className={'nx-fr-field'}>
                        <span className={'nx-fr-label'}>
                            Title <small>{title.length}/150</small>
                        </span>
                        <input className={'nx-fr-input'} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} placeholder={'e.g. Paper 1.21: server stops with "Failed to bind to port"'} autoFocus />
                    </label>
                    {similar.length > 0 && (
                        <div className={'nx-fr-similar'}>
                            <span><Fa icon={'lightbulb'} /> Maybe this was already answered:</span>
                            {similar.map((t) => (
                                <a key={t.id} href={`/?forum=1&t=${t.id}`} target={'_blank'} rel={'noopener noreferrer'}>
                                    {t.solved ? <Fa icon={'circle-check'} className={'is-ok'} /> : <Fa icon={'comment'} />}
                                    <span>{t.title}</span>
                                    <small>{t.replies} replies</small>
                                </a>
                            ))}
                        </div>
                    )}
                    <div className={'nx-fr-field'}>
                        <span className={'nx-fr-label'}>Your problem / post</span>
                        <Composer
                            value={body}
                            onChange={setBody}
                            rows={12}
                            placeholder={'What did you try, what happened, and what did you expect?\n\nPaste the error from the console in a code block (```), and add screenshots.'}
                            pictures={s.images ? pics : null}
                            maxImages={s.maxImages}
                            error={error}
                            footer={<Btn primary type={'submit'} icon={'paper-plane'} busy={busy}>Post thread</Btn>}
                        />
                    </div>
                </form>
                <aside className={'nx-fr-aside'}>
                    <section className={'nx-fr-card nx-fr-side nx-fr-how'}>
                        <h3><Fa icon={'list-check'} /> A good question has</h3>
                        <ul>
                            <li><Fa icon={'gamepad'} /> The game, version and the software (Paper, Forge, txAdmin…).</li>
                            <li><Fa icon={'terminal'} /> The exact error from the console.</li>
                            <li><Fa icon={'shoe-prints'} /> What you already tried.</li>
                            <li><Fa icon={'user-secret'} /> No passwords, tokens or IPs of other people.</li>
                        </ul>
                    </section>
                    {s.filter && (
                        <section className={'nx-fr-card nx-fr-side nx-fr-how'}>
                            <h3><Fa icon={'shield-halved'} /> Friendly forum</h3>
                            <p className={'nx-fr-muted'}>Posts with swearing, insults or slurs are not published. Keep it friendly, everyone here is here to help.</p>
                        </section>
                    )}
                    <RulesCard rules={s.rules} />
                </aside>
            </div>
        </>
    );
}

/* ------------------------------------------------------------------ one thread */

function Helpful({ count, liked, onClick, disabled }: { count: number; liked: boolean; onClick: () => void; disabled?: boolean }) {
    return (
        <button type={'button'} className={'nx-fr-act' + (liked ? ' is-on' : '')} onClick={onClick} disabled={disabled} title={disabled ? 'Your own post' : liked ? 'Remove helpful' : 'This helped me'}>
            <Fa icon={'thumbs-up'} /> Helpful{count > 0 && <b>{count}</b>}
        </button>
    );
}

function PostCard({
    id,
    kind,
    author,
    body,
    images,
    createdAt,
    editedAt,
    likes,
    liked,
    likesOn,
    isMine,
    solution,
    head,
    actions,
    onLike,
    onSave,
    editTitle,
    footExtra,
}: {
    id: string;
    kind: 'op' | 'reply';
    author: ForumPost['author'];
    body: string;
    images: string[];
    createdAt: string | null;
    editedAt: string | null;
    likes: number;
    liked: boolean;
    likesOn: boolean;
    isMine: boolean;
    solution?: boolean;
    head?: ReactNode;
    actions: Parameters<typeof Kebab>[0]['items'];
    onLike: () => void;
    onSave: ((body: string, title?: string) => Promise<void>) | null;
    editTitle?: string;
    footExtra?: ReactNode;
}) {
    const [editing, setEditing] = useState(false);
    const [text, setText] = useState(body);
    const [title, setTitle] = useState(editTitle ?? '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const items = onSave ? [{ label: 'Edit', icon: 'pen', onClick: () => { setText(body); setTitle(editTitle ?? ''); setError(null); setEditing(true); } }, ...actions] : actions;

    return (
        <article id={id} className={'nx-fr-post' + (kind === 'op' ? ' is-op' : '') + (solution ? ' is-solution' : '')}>
            <div className={'nx-fr-post-author'}>
                <Avatar user={author} size={kind === 'op' ? 52 : 44} />
                <div className={'nx-fr-post-who'}>
                    <AuthorName user={author} />
                    {author && (
                        <small>
                            {author.posts} posts{author.joined ? ` · joined ${new Date(author.joined).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}` : ''}
                        </small>
                    )}
                </div>
            </div>
            <div className={'nx-fr-post-body'}>
                <div className={'nx-fr-post-top'}>
                    <span className={'nx-fr-muted'} title={fullDate(createdAt)}>
                        {solution && <span className={'nx-fr-chip is-solved'}><Fa icon={'circle-check'} /> Solution</span>}
                        {kind === 'op' && <span className={'nx-fr-chip is-op'}>Author</span>}
                        {ago(createdAt)}
                        {editedAt && <em title={fullDate(editedAt)}> · edited</em>}
                    </span>
                    {items.length > 0 && <Kebab items={items} label={'Post actions'} />}
                </div>
                {head}
                {editing ? (
                    <div className={'nx-fr-edit'}>
                        {editTitle !== undefined && <input className={'nx-fr-input'} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} />}
                        <Composer
                            value={text}
                            onChange={setText}
                            rows={6}
                            placeholder={''}
                            error={error}
                            autoFocus
                            footer={
                                <span className={'nx-fr-edit-btns'}>
                                    <Btn onClick={() => setEditing(false)} disabled={busy}>Cancel</Btn>
                                    <Btn
                                        primary
                                        icon={'check'}
                                        busy={busy}
                                        onClick={() => {
                                            if (!onSave) return;
                                            setBusy(true);
                                            setError(null);
                                            onSave(text.trim(), editTitle !== undefined ? title.trim() : undefined)
                                                .then(() => setEditing(false))
                                                .catch((e) => setError(errorText(e)))
                                                .finally(() => setBusy(false));
                                        }}
                                    >
                                        Save
                                    </Btn>
                                </span>
                            }
                        />
                    </div>
                ) : (
                    <>
                        <ForumText text={body} />
                        <Gallery images={images} />
                    </>
                )}
                <div className={'nx-fr-post-foot'}>
                    {likesOn && <Helpful count={likes} liked={liked} onClick={onLike} disabled={isMine} />}
                    {footExtra}
                </div>
            </div>
        </article>
    );
}

function MoveModal({ current, categories, onClose, onMove }: { current: string; categories: ForumCategory[]; onClose: () => void; onMove: (slug: string) => Promise<void> }) {
    const [slug, setSlug] = useState(current);
    const [busy, setBusy] = useState(false);
    return (
        <Modal
            title={'Move thread'}
            text={'Pick the category this thread belongs in.'}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
                    <Btn primary icon={'arrow-right-arrow-left'} busy={busy} disabled={slug === current} onClick={() => { setBusy(true); onMove(slug).finally(() => setBusy(false)); }}>Move</Btn>
                </>
            }
        >
            <div className={'nx-fr-catpick is-col'}>
                {categories.map((c) => (
                    <button key={c.id} type={'button'} className={slug === c.slug ? 'on' : ''} style={{ ['--c' as string]: c.color }} onClick={() => setSlug(c.slug)}>
                        <Fa icon={c.icon || 'comments'} /> {c.name}
                    </button>
                ))}
            </div>
        </Modal>
    );
}

function ThreadView({ id, home, go, onChanged }: { id: number; home: ForumHome; go: Go; onChanged: () => void }) {
    const [data, setData] = useState<ThreadDetail | null>(null);
    const [error, setError] = useState<unknown>(null);
    const [reply, setReply] = useState('');
    const [replyError, setReplyError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [moving, setMoving] = useState(false);
    const pics = usePictures(home.settings.maxImages);
    const jumpTo = useRef<string | null>(null);

    const load = useCallback(() => getThread(id).then((d) => { setData(d); setError(null); }).catch(setError), [id]);
    useEffect(() => { load(); }, [load]);
    useEffect(() => {
        if (data) document.title = `${data.thread.title} | ${home.settings.title}`;
        if (data && jumpTo.current) {
            const el = document.getElementById(jumpTo.current);
            jumpTo.current = null;
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, [data, home.settings.title]);

    const run = (p: Promise<unknown>, ok?: string) =>
        p.then(() => { if (ok) toast.success(ok); return load(); }).catch((e) => toast.error(errorText(e)));

    if (error) {
        return (
            <Empty icon={'comment-slash'} title={'Thread not found'} text={errorText(error)}>
                <Btn icon={'arrow-left'} onClick={() => go({ forum: '1' })}>Back to the forum</Btn>
            </Empty>
        );
    }
    if (!data) return <Skeleton rows={6} />;

    const t = data.thread;
    const staff = data.staff;
    const solution = t.solutionId ? data.posts.find((p) => p.id === t.solutionId) : null;
    const likesOn = home.settings.likes;

    const report = async (post: number | null) => {
        const reason = await askText({ title: 'Report to the team', text: 'Tell the team what is wrong with this post. The author does not see who reported it.', label: 'Reason', multiline: true, maxLength: 500, confirm: 'Send report', icon: 'flag' });
        if (reason && reason.trim().length >= 3) run(reportContent(t.id, post, reason.trim()), 'Thanks, the team will take a look.');
    };
    const share = (anchor?: string) => {
        const url = `${window.location.origin}/?forum=1&t=${t.id}${anchor ? `#${anchor}` : ''}`;
        navigator.clipboard?.writeText(url).then(() => toast.success('Link copied.'), () => toast.error('Could not copy the link.'));
    };
    const manage = (username?: string) => go({ forum: 'admin', tab: 'members', q: username ?? '' });

    const sendReply = (e: FormEvent) => {
        e.preventDefault();
        if (reply.trim().length < 2) return setReplyError('Write a reply first.');
        setBusy(true);
        setReplyError(null);
        replyThread(t.id, reply.trim(), pics.files)
            .then((r) => {
                setReply('');
                pics.setFiles([]);
                jumpTo.current = `post-${r.id}`;
                onChanged();
                return load();
            })
            .catch((err) => setReplyError(errorText(err)))
            .finally(() => setBusy(false));
    };

    const opActions = [
        { label: 'Copy link', icon: 'link', onClick: () => share() },
        { label: 'Report', icon: 'flag', hidden: t.author?.id === home.me.id, onClick: () => report(null) },
        { label: t.pinned ? 'Unpin' : 'Pin to the top', icon: 'thumbtack', hidden: !staff, onClick: () => run(moderateThread(t.id, { pinned: !t.pinned }), t.pinned ? 'Unpinned.' : 'Pinned.') },
        { label: t.locked ? 'Unlock replies' : 'Lock replies', icon: t.locked ? 'lock-open' : 'lock', hidden: !staff, onClick: () => run(moderateThread(t.id, { locked: !t.locked }), t.locked ? 'Replies are open again.' : 'Thread locked.') },
        { label: 'Move to category', icon: 'arrow-right-arrow-left', hidden: !staff, onClick: () => setMoving(true) },
        { label: 'Mark as unsolved', icon: 'circle-xmark', hidden: !staff || !t.solved, onClick: () => run(moderateThread(t.id, { solved: false }), 'Marked as unsolved.') },
        { label: 'Manage author', icon: 'user-shield', hidden: !staff || !t.author || t.author.staff, onClick: () => manage(t.author?.username) },
        {
            label: 'Delete thread',
            icon: 'trash',
            danger: true,
            hidden: !t.canDelete,
            onClick: async () => {
                if (!(await askConfirm({ title: 'Delete this thread?', text: 'The thread, every reply and its pictures are removed for good.', tone: 'danger', confirm: 'Delete', icon: 'trash' }))) return;
                deleteThread(t.id).then(() => { toast.success('Thread deleted.'); onChanged(); go(t.category ? { forum: '1', c: t.category.slug } : { forum: '1' }); }).catch((e) => toast.error(errorText(e)));
            },
        },
    ];

    return (
        <>
            <nav className={'nx-fr-crumbs'}>
                <button type={'button'} onClick={() => go({ forum: '1' })}><Fa icon={'comments'} /> {home.settings.title}</button>
                <Fa icon={'chevron-right'} />
                {t.category && <CategoryChip c={t.category} onClick={() => go({ forum: '1', c: t.category!.slug })} />}
            </nav>
            <header className={'nx-fr-thead'}>
                <h1>{t.title}</h1>
                <div className={'nx-fr-thead-meta'}>
                    <StatusChips t={t} />
                    <span><Fa icon={'comment'} /> {t.replies} {t.replies === 1 ? 'reply' : 'replies'}</span>
                    <span><Fa icon={'eye'} /> {compact(t.views)} views</span>
                    <span title={fullDate(t.createdAt)}><Fa icon={'clock'} /> {ago(t.createdAt)}</span>
                </div>
            </header>

            <div className={'nx-fr-thread'}>
                <PostCard
                    id={'post-0'}
                    kind={'op'}
                    author={t.author}
                    body={t.body}
                    images={t.images}
                    createdAt={t.createdAt}
                    editedAt={t.editedAt}
                    likes={t.likes}
                    liked={t.liked}
                    likesOn={likesOn}
                    isMine={t.author?.id === home.me.id}
                    actions={opActions}
                    editTitle={t.title}
                    onLike={() => run(toggleLike('thread', t.id))}
                    onSave={t.canEdit ? (body, title) => editThread(t.id, title ?? t.title, body).then(() => { toast.success('Saved.'); load(); onChanged(); }) : null}
                    footExtra={<button type={'button'} className={'nx-fr-act'} onClick={() => share()}><Fa icon={'share-nodes'} /> Share</button>}
                />

                {solution && (
                    <button type={'button'} className={'nx-fr-solved'} onClick={() => document.getElementById(`post-${solution.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
                        <span className={'nx-fr-solved-ic'}><Fa icon={'circle-check'} /></span>
                        <span>
                            <strong>Solved by <AuthorName user={solution.author} small chips={false} /></strong>
                            <small>{solution.body.replace(/```[\s\S]*?```/g, ' [code] ').replace(/[`*>]/g, '').replace(/\s+/g, ' ').slice(0, 180)}</small>
                        </span>
                        <span className={'nx-fr-solved-go'}>Jump to the answer <Fa icon={'arrow-down'} /></span>
                    </button>
                )}

                {data.posts.length > 0 && (
                    <div className={'nx-fr-divider'}>
                        <span>{data.posts.length} {data.posts.length === 1 ? 'reply' : 'replies'}</span>
                    </div>
                )}

                {data.posts.map((p) => {
                    const mine = p.author?.id === home.me.id;
                    return (
                        <PostCard
                            key={p.id}
                            id={`post-${p.id}`}
                            kind={'reply'}
                            author={p.author}
                            body={p.body}
                            images={p.images}
                            createdAt={p.createdAt}
                            editedAt={p.editedAt}
                            likes={p.likes}
                            liked={p.liked}
                            likesOn={likesOn}
                            isMine={mine}
                            solution={p.solution}
                            onLike={() => run(toggleLike('post', p.id))}
                            onSave={p.canEdit ? (body) => editPost(p.id, body).then(() => { toast.success('Saved.'); load(); }) : null}
                            actions={[
                                { label: 'Copy link', icon: 'link', onClick: () => share(`post-${p.id}`) },
                                { label: 'Report', icon: 'flag', hidden: mine, onClick: () => report(p.id) },
                                { label: 'Manage author', icon: 'user-shield', hidden: !staff || !p.author || p.author.staff, onClick: () => manage(p.author?.username) },
                                {
                                    label: 'Delete reply',
                                    icon: 'trash',
                                    danger: true,
                                    hidden: !p.canDelete,
                                    onClick: async () => {
                                        if (!(await askConfirm({ title: 'Delete this reply?', text: 'It is removed for good, with its pictures.', tone: 'danger', confirm: 'Delete', icon: 'trash' }))) return;
                                        run(deletePost(p.id), 'Reply deleted.').then(onChanged);
                                    },
                                },
                            ]}
                            footExtra={
                                t.canSolve ? (
                                    <button
                                        type={'button'}
                                        className={'nx-fr-act is-solve' + (p.solution ? ' is-on' : '')}
                                        onClick={() => run(setSolution(t.id, p.solution ? null : p.id), p.solution ? 'Solution removed.' : 'Marked as the solution. Thanks!')}
                                    >
                                        <Fa icon={'circle-check'} /> {p.solution ? 'Solution' : 'Mark as solution'}
                                    </button>
                                ) : null
                            }
                        />
                    );
                })}

                {t.canReply ? (
                    <form className={'nx-fr-reply'} onSubmit={sendReply}>
                        <Avatar user={home.me} size={44} />
                        <div>
                            <span className={'nx-fr-reply-as'}>
                                Reply as <AuthorName user={home.me} small />
                            </span>
                            <Composer
                                value={reply}
                                onChange={setReply}
                                rows={5}
                                placeholder={t.solved ? 'This thread is solved. Add something useful…' : 'Help out: what should they try?'}
                                pictures={home.settings.images ? pics : null}
                                maxImages={home.settings.maxImages}
                                error={replyError}
                                footer={<Btn primary type={'submit'} icon={'reply'} busy={busy}>Post reply</Btn>}
                            />
                        </div>
                    </form>
                ) : t.locked ? (
                    <div className={'nx-fr-locked'}><Fa icon={'lock'} /> This thread is locked. New replies are off.</div>
                ) : (
                    <BlockedNote text={data.blocked} />
                )}
            </div>
            {moving && (
                <MoveModal
                    current={t.category?.slug ?? ''}
                    categories={home.categories}
                    onClose={() => setMoving(false)}
                    onMove={(slug) => run(moderateThread(t.id, { category: slug }), 'Thread moved.').then(() => { setMoving(false); onChanged(); })}
                />
            )}
        </>
    );
}

/* ------------------------------------------------------------------ page */

export default function ForumPage() {
    const navigate = useNavigate();
    useLocation();
    const params = queryParams();
    const view = params.get('forum') ?? '1';
    const category = params.get('c') ?? '';
    const thread = Number(params.get('t') ?? '');
    const { home, error, reload } = useHome();

    const go: Go = useCallback(
        (p) => {
            goQuery(navigate as never, p);
            window.scrollTo({ top: 0 });
        },
        [navigate]
    );

    const key = useMemo(() => `${view}-${category}-${thread}`, [view, category, thread]);
    useEffect(() => {
        if (home && !thread) document.title = view === 'new' ? `New thread | ${home.settings.title}` : home.settings.title;
    }, [home, view, thread, key]);

    return (
        <div className={'nx-page nx-forum'}>
            {error && !home ? (
                <Empty icon={'triangle-exclamation'} title={'The forum could not be loaded'} text={errorText(error)}>
                    <Btn icon={'rotate'} onClick={reload}>Try again</Btn>
                </Empty>
            ) : !home ? (
                <Skeleton rows={6} />
            ) : view === 'new' ? (
                <NewView key={key} home={home} go={go} initial={category} onPosted={reload} />
            ) : thread > 0 ? (
                <ThreadView key={key} id={thread} home={home} go={go} onChanged={reload} />
            ) : (
                <HomeView key={key} home={home} go={go} category={category} />
            )}
        </div>
    );
}

export { VerifiedBadge };
