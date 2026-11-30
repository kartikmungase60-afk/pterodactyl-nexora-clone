/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:a5bc78dd0b
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { askConfirm } from '@/nexora/dialog';
import { Btn, Empty, Field, Kebab, Modal, Skeleton, Toggle, errorText, fullDate } from '@/nexora/server/ui';
import type { AdminCategory, AdminMember, ForumAdminData, ForumAuthor, ForumFlag, ForumReport, ForumSettings } from '@/nexora/forum/api';
import {
    clearFlags, deleteCategory, getForumAdmin, handleReport, listFlags, listMembers, listReports, orderCategories, saveCategory, saveForumSettings,
    saveMember, testFilter,
} from '@/nexora/forum/api';
import { AuthorName, Avatar, VerifiedBadge, ago } from '@/nexora/forum/parts';
import { goQuery, queryParams } from '@/nexora/query';

/*
 * Admin -> Forum (/?forum=admin[&tab=members&q=name]). Settings, word filter, categories,
 * members (verified badge, title, mute / ban), reports and the posts the filter stopped.
 */

type Tab = 'settings' | 'filter' | 'categories' | 'members' | 'reports' | 'blocked';
type Go = (p: Record<string, string>) => void;

const BADGE_COLORS: [string, string][] = [
    ['#0095f6', 'Instagram blue'],
    ['#1d9bf0', 'X blue'],
    ['#22c55e', 'Green'],
    ['#f5b301', 'Gold'],
    ['#a855f7', 'Purple'],
    ['#ef4444', 'Red'],
];
const ICONS = ['comments', 'life-ring', 'circle-question', 'gamepad', 'cube', 'car-side', 'radiation', 'book-open', 'bullhorn', 'star', 'mug-hot', 'code', 'server', 'shield-halved', 'bug', 'lightbulb', 'puzzle-piece', 'credit-card', 'globe', 'heart'];

const on = (v: string) => v === '1';
const bit = (b: boolean) => (b ? '1' : '0');

function Section({ icon, title, text, children, aside }: { icon: string; title: string; text?: ReactNode; children: ReactNode; aside?: ReactNode }) {
    return (
        <section className={'nx-fra-sec'}>
            <header>
                <span className={'nx-fra-sec-ic'}><Fa icon={icon} /></span>
                <div>
                    <h3>{title}</h3>
                    {text && <p>{text}</p>}
                </div>
                {aside}
            </header>
            <div className={'nx-fra-sec-body'}>{children}</div>
        </section>
    );
}

/** Like <Field>, but a <div>: for groups of buttons (a <label> would send every click to its first control). */
function Box({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
    return (
        <div className={'esp-field'}>
            <span className={'esp-field-label'}>{label}</span>
            {children}
            {hint && <small className={'esp-field-hint'}>{hint}</small>}
        </div>
    );
}

function SwitchRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
    return (
        <div className={'nx-fra-switch'}>
            <span>
                <strong>{label}</strong>
                {hint && <small>{hint}</small>}
            </span>
            <Toggle on={value} onChange={onChange} label={label} />
        </div>
    );
}

/* ------------------------------------------------------------------ settings + filter */

function SettingsTab({ s, set }: { s: ForumSettings; set: (p: Partial<ForumSettings>) => void }) {
    const preview: ForumAuthor = { id: 1, username: 'admin', name: '', avatar: '', verified: on(s.verified_admins), staff: true, role: s.staff_label, title: '', posts: 128, joined: null, deleted: false };
    const member: ForumAuthor = { id: 4, username: 'marko', name: '', avatar: '', verified: true, staff: false, role: '', title: 'Helper', posts: 42, joined: null, deleted: false };
    return (
        <div className={'nx-fra-grid'}>
            <Section icon={'sliders'} title={'General'} text={'Name and welcome text of the forum, and the rules shown next to every new thread.'}>
                <Field label={'Forum Title'} hint={'Also the label in the sidebar.'}>
                    <input className={'esp-input'} value={s.title} maxLength={40} onChange={(e) => set({ title: e.target.value })} />
                </Field>
                <Field label={'Intro Text'}>
                    <input className={'esp-input'} value={s.intro} maxLength={200} onChange={(e) => set({ intro: e.target.value })} />
                </Field>
                <Field label={'Rules'} hint={'One rule per line.'}>
                    <textarea value={s.rules} rows={6} maxLength={3000} onChange={(e) => set({ rules: e.target.value })} />
                </Field>
            </Section>

            <Section icon={'pen-to-square'} title={'Posting'} text={'Who may write, what a post may have, and how fast.'}>
                <Field label={'Who Can Post'} hint={'Everyone can always read the forum.'}>
                    <select value={s.who_can_post} onChange={(e) => set({ who_can_post: e.target.value as ForumSettings['who_can_post'] })}>
                        <option value={'all'}>Everyone with an account</option>
                        <option value={'customers'}>Only customers (users who own a server)</option>
                        <option value={'staff'}>Only the team (read-only for users)</option>
                    </select>
                </Field>
                <SwitchRow label={'Pictures'} hint={'Upload, paste or drop screenshots (PNG, JPG, WEBP, GIF up to 5 MB).'} value={on(s.images)} onChange={(v) => set({ images: bit(v) })} />
                {on(s.images) && (
                    <Field label={'Pictures per Post'} aside={s.max_images}>
                        <input type={'range'} min={1} max={10} value={s.max_images} onChange={(e) => set({ max_images: e.target.value })} />
                    </Field>
                )}
                <SwitchRow label={'Links'} hint={'Off: users can not post links (admins always can). Stops most spam.'} value={on(s.allow_links)} onChange={(v) => set({ allow_links: bit(v) })} />
                <SwitchRow label={'"Helpful" Votes'} hint={'Members mark replies that helped them.'} value={on(s.likes)} onChange={(v) => set({ likes: bit(v) })} />
                <SwitchRow label={'Solutions'} hint={'The author marks the reply that fixed the problem; the thread shows as solved.'} value={on(s.solutions)} onChange={(v) => set({ solutions: bit(v) })} />
                <div className={'nx-fra-2'}>
                    <Field label={'Slow Mode'} hint={'Seconds between two posts of a user. 0 = off.'}>
                        <input className={'esp-input'} type={'number'} min={0} max={3600} value={s.slow_mode} onChange={(e) => set({ slow_mode: e.target.value })} />
                    </Field>
                    <Field label={'Editing Window'} hint={'Minutes a post can be edited. 0 = always.'}>
                        <input className={'esp-input'} type={'number'} min={0} max={10080} value={s.edit_minutes} onChange={(e) => set({ edit_minutes: e.target.value })} />
                    </Field>
                </div>
            </Section>

            <Section icon={'certificate'} title={'Verified Badge'} text={'The blue check next to a name, like on Instagram. Give it to members in the Members tab.'}>
                <div className={'nx-fra-badgeprev'}>
                    <span><Avatar user={preview} size={34} /><AuthorName user={preview} /></span>
                    <span><Avatar user={member} size={34} /><AuthorName user={member} /></span>
                </div>
                <SwitchRow label={'Administrators Are Verified'} hint={'Every root admin gets the badge automatically.'} value={on(s.verified_admins)} onChange={(v) => set({ verified_admins: bit(v) })} />
                <Box label={'Badge Colour'}>
                    <div className={'nx-fra-colors'}>
                        {BADGE_COLORS.map(([c, label]) => (
                            <button key={c} type={'button'} className={s.badge_color === c ? 'on' : ''} title={label} onClick={() => set({ badge_color: c })}>
                                <VerifiedBadge size={22} color={c} />
                            </button>
                        ))}
                        <label className={'nx-fra-color-custom'} title={'Own colour'}>
                            <input type={'color'} value={s.badge_color} onChange={(e) => set({ badge_color: e.target.value })} />
                            <code>{s.badge_color}</code>
                        </label>
                    </div>
                </Box>
                <div className={'nx-fra-2'}>
                    <Field label={'Badge Tooltip'}>
                        <input className={'esp-input'} value={s.badge_label} maxLength={24} onChange={(e) => set({ badge_label: e.target.value })} />
                    </Field>
                    <Field label={'Admin Label'} hint={'Tag next to admin names. Empty = none.'}>
                        <input className={'esp-input'} value={s.staff_label} maxLength={20} onChange={(e) => set({ staff_label: e.target.value })} />
                    </Field>
                </div>
            </Section>

            <Section icon={'envelope'} title={'E-mails'} text={'Sent with your Mail Templates design.'}>
                <SwitchRow label={'E-mail on New Replies'} hint={'The author of a thread gets an e-mail when someone answers (at most one per thread every 30 minutes).'} value={on(s.email_replies)} onChange={(v) => set({ email_replies: bit(v) })} />
                <a className={'nx-fra-link'} href={'/?mails=admin'}><Fa icon={'pen-ruler'} /> Edit the text in Mail Templates → Community Forum</a>
            </Section>
        </div>
    );
}

function FilterTab({ s, set, langs }: { s: ForumSettings; set: (p: Partial<ForumSettings>) => void; langs: ForumAdminData['languages'] }) {
    const picked = s.filter_langs.split(',').filter(Boolean);
    const [text, setText] = useState('You are an idiot, this f*cking mod is sh1t.\nJebem ti ovaj server, k u r a c.\nMy server class crashes, pass me the cockpit plugin.');
    const [result, setResult] = useState<{ blocked: string[]; masked: string | null } | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!text.trim()) {
            setResult(null);
            return;
        }
        setBusy(true);
        const t = setTimeout(() => testFilter(text, s).then(setResult).catch(() => setResult(null)).finally(() => setBusy(false)), 350);
        return () => clearTimeout(t);
    }, [text, s]);

    const toggleLang = (code: string) => {
        const next = picked.includes(code) ? picked.filter((c) => c !== code) : [...picked, code];
        set({ filter_langs: next.join(',') });
    };

    return (
        <div className={'nx-fra-grid'}>
            <Section
                icon={'shield-halved'}
                title={'Word Filter'}
                text={'Posts with swearing, insults or slurs are stopped before they are saved. Tricks like "f*ck", "sh1t", "f u c k", "fuuuck", Cyrillic and accents are caught too.'}
                aside={<Toggle on={on(s.filter)} onChange={(v) => set({ filter: bit(v) })} label={'Word filter'} />}
            >
                <Box label={'When a Post Has a Blocked Word'}>
                    <div className={'nx-fra-seg'}>
                        <button type={'button'} className={s.filter_mode === 'block' ? 'on' : ''} onClick={() => set({ filter_mode: 'block' })}>
                            <Fa icon={'ban'} />
                            <span><strong>Do not post it</strong><small>The user sees which words to remove.</small></span>
                        </button>
                        <button type={'button'} className={s.filter_mode === 'mask' ? 'on' : ''} onClick={() => set({ filter_mode: 'mask' })}>
                            <Fa icon={'asterisk'} />
                            <span><strong>Hide the words</strong><small>Posted as "f***". Spaced-out words are still blocked.</small></span>
                        </button>
                    </div>
                </Box>
                <Box label={'Built-in Lists'} hint={'Pick the languages your community writes in.'}>
                    <div className={'nx-fra-langs'}>
                        {Object.entries(langs).map(([code, l]) => (
                            <button key={code} type={'button'} className={picked.includes(code) ? 'on' : ''} onClick={() => toggleLang(code)}>
                                <Fa icon={picked.includes(code) ? 'square-check' : 'square'} />
                                <span>
                                    <strong>{l.label}</strong>
                                    <small>{l.profanity + (on(s.filter_insults) ? l.insults : 0)} words</small>
                                </span>
                            </button>
                        ))}
                    </div>
                </Box>
                <SwitchRow label={'Insults & Slurs'} hint={'Besides swearing also "idiot", "debil", "kreten", hate slurs…'} value={on(s.filter_insults)} onChange={(v) => set({ filter_insults: bit(v) })} />
                <div className={'nx-fra-2'}>
                    <Field label={'Your Own Words'} hint={'One per line. word = whole word, word* = starts with, *word* = anywhere, two words = a phrase.'}>
                        <textarea value={s.filter_words} rows={6} onChange={(e) => set({ filter_words: e.target.value })} placeholder={'scam*\nfree nitro\n*otherhost*'} />
                    </Field>
                    <Field label={'Always Allowed'} hint={'Words that must never be blocked (one per line).'}>
                        <textarea value={s.filter_allowed} rows={6} onChange={(e) => set({ filter_allowed: e.target.value })} placeholder={'scunthorpe\nanalytics'} />
                    </Field>
                </div>
            </Section>

            <Section icon={'flask'} title={'Test the Filter'} text={'Type anything, the result uses the settings on this page (also unsaved ones).'}>
                <textarea className={'nx-fra-test'} value={text} rows={5} onChange={(e) => setText(e.target.value)} />
                <div className={'nx-fra-result' + (result?.blocked.length ? ' is-bad' : result ? ' is-ok' : '')}>
                    {busy && !result ? (
                        <span className={'nx-fr-muted'}><Fa icon={'circle-notch'} className={'fa-spin'} /> Checking…</span>
                    ) : !result ? (
                        <span className={'nx-fr-muted'}>Type something above.</span>
                    ) : result.blocked.length ? (
                        <>
                            <strong><Fa icon={'ban'} /> {s.filter_mode === 'mask' ? 'These words are hidden' : 'This post would not be sent'}</strong>
                            <div className={'nx-fra-words'}>{result.blocked.map((w) => <code key={w}>{w}</code>)}</div>
                            {result.masked !== null && <pre>{result.masked}</pre>}
                        </>
                    ) : (
                        <strong><Fa icon={'circle-check'} /> Clean, this would be posted.</strong>
                    )}
                </div>
            </Section>

            <Section icon={'volume-xmark'} title={'Automatic Mute'} text={'Users who keep trying get a break from posting.'}>
                <div className={'nx-fra-2'}>
                    <Field label={'Blocked Posts per Day'} hint={'After this many stopped posts in 24 hours the user is muted. 0 = never.'}>
                        <input className={'esp-input'} type={'number'} min={0} max={50} value={s.auto_mute} onChange={(e) => set({ auto_mute: e.target.value })} />
                    </Field>
                    <Field label={'Mute For (hours)'}>
                        <input className={'esp-input'} type={'number'} min={1} max={8760} value={s.mute_hours} onChange={(e) => set({ mute_hours: e.target.value })} />
                    </Field>
                </div>
                <p className={'nx-fr-muted'}><Fa icon={'circle-info'} /> Admins are never muted or filtered out by the mute. Mutes are listed (and lifted) in the Members tab.</p>
            </Section>
        </div>
    );
}

/* ------------------------------------------------------------------ categories */

function CategoryModal({ c, onClose, onSaved }: { c: Partial<AdminCategory>; onClose: () => void; onSaved: (list: AdminCategory[]) => void }) {
    const [v, setV] = useState<Partial<AdminCategory>>({ color: '#6366f1', icon: 'comments', staffOnly: false, ...c });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const save = () => {
        setBusy(true);
        setError(null);
        saveCategory(v)
            .then((r) => { onSaved(r.categories); toast.success('Category saved.'); onClose(); })
            .catch((e) => setError(errorText(e)))
            .finally(() => setBusy(false));
    };
    return (
        <Modal
            title={c.id ? 'Edit category' : 'New category'}
            onClose={onClose}
            busy={busy}
            footer={<><Btn onClick={onClose} disabled={busy}>Cancel</Btn><Btn primary icon={'check'} busy={busy} onClick={save}>Save</Btn></>}
        >
            <div className={'nx-fra-catprev'} style={{ ['--c' as string]: v.color }}>
                <span className={'nx-fr-catcard-ic'}><Fa icon={v.icon || 'comments'} /></span>
                <span><strong>{v.name || 'Category name'}</strong><small>{v.description || 'Short description'}</small></span>
            </div>
            <Field label={'Name'} error={error}>
                <input className={'esp-input'} value={v.name ?? ''} maxLength={80} onChange={(e) => setV({ ...v, name: e.target.value })} autoFocus />
            </Field>
            <Field label={'Description'}>
                <input className={'esp-input'} value={v.description ?? ''} maxLength={255} onChange={(e) => setV({ ...v, description: e.target.value })} />
            </Field>
            <Field label={'Address'} hint={'Used in the link: /?forum=1&c=…  Empty = from the name.'}>
                <input className={'esp-input'} value={v.slug ?? ''} maxLength={80} onChange={(e) => setV({ ...v, slug: e.target.value })} placeholder={'help'} />
            </Field>
            <Box label={'Icon'}>
                <div className={'nx-fra-icons'}>
                    {ICONS.map((i) => (
                        <button key={i} type={'button'} className={v.icon === i ? 'on' : ''} onClick={() => setV({ ...v, icon: i })} aria-label={i}>
                            <Fa icon={i} />
                        </button>
                    ))}
                </div>
            </Box>
            <Box label={'Colour'}>
                <div className={'nx-fra-colorrow'}>
                    <input type={'color'} value={v.color} onChange={(e) => setV({ ...v, color: e.target.value })} />
                    <code>{v.color}</code>
                </div>
            </Box>
            <div className={'nx-fra-switch'}>
                <span><strong>Only the team can start threads</strong><small>For announcements and news. Everyone can still reply.</small></span>
                <Toggle on={Boolean(v.staffOnly)} onChange={(b) => setV({ ...v, staffOnly: b })} label={'Team only'} />
            </div>
        </Modal>
    );
}

function DeleteCategoryModal({ c, all, onClose, onDone }: { c: AdminCategory; all: AdminCategory[]; onClose: () => void; onDone: (l: AdminCategory[]) => void }) {
    const others = all.filter((o) => o.id !== c.id);
    const [to, setTo] = useState<number | null>(others[0]?.id ?? null);
    const [busy, setBusy] = useState(false);
    return (
        <Modal
            title={`Delete "${c.name}"?`}
            text={c.threads ? `Its ${c.threads} threads move to the category you pick.` : 'The category is empty.'}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
                    <Btn danger icon={'trash'} busy={busy} disabled={c.threads > 0 && !to} onClick={() => { setBusy(true); deleteCategory(c.id, to).then((r) => { onDone(r.categories); toast.success('Category deleted.'); onClose(); }).catch((e) => toast.error(errorText(e))).finally(() => setBusy(false)); }}>Delete</Btn>
                </>
            }
        >
            {c.threads > 0 && (
                <Field label={'Move the threads to'}>
                    <select value={to ?? ''} onChange={(e) => setTo(Number(e.target.value))}>
                        {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                </Field>
            )}
        </Modal>
    );
}

function CategoriesTab({ list, setList, go }: { list: AdminCategory[]; setList: (l: AdminCategory[]) => void; go: Go }) {
    const [edit, setEdit] = useState<Partial<AdminCategory> | null>(null);
    const [del, setDel] = useState<AdminCategory | null>(null);
    const move = (i: number, d: -1 | 1) => {
        const next = [...list];
        const [x] = next.splice(i, 1);
        next.splice(i + d, 0, x);
        setList(next);
        orderCategories(next.map((c) => c.id)).then((r) => setList(r.categories)).catch((e) => toast.error(errorText(e)));
    };
    return (
        <Section icon={'folder-tree'} title={'Categories'} text={'Topics of the forum, in this order on the forum page.'} aside={<Btn primary icon={'plus'} onClick={() => setEdit({})}>New category</Btn>}>
            <div className={'nx-fra-cats'}>
                {list.map((c, i) => (
                    <div key={c.id} className={'nx-fra-cat'} style={{ ['--c' as string]: c.color }}>
                        <span className={'nx-fra-order'}>
                            <button type={'button'} disabled={i === 0} onClick={() => move(i, -1)} aria-label={'Move up'}><Fa icon={'chevron-up'} /></button>
                            <button type={'button'} disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label={'Move down'}><Fa icon={'chevron-down'} /></button>
                        </span>
                        <span className={'nx-fr-catcard-ic'}><Fa icon={c.icon || 'comments'} /></span>
                        <span className={'nx-fra-cat-main'}>
                            <strong>
                                {c.name}
                                {c.staffOnly && <span className={'nx-fr-chip is-sm is-team'}><Fa icon={'shield-halved'} /> Team only</span>}
                            </strong>
                            <small>{c.description || <em>No description</em>}</small>
                        </span>
                        <code className={'nx-fra-slug'}>{c.slug}</code>
                        <span className={'nx-fra-num'}>{c.threads} threads</span>
                        <Kebab
                            items={[
                                { label: 'Open', icon: 'arrow-up-right-from-square', onClick: () => go({ forum: '1', c: c.slug }) },
                                { label: 'Edit', icon: 'pen', onClick: () => setEdit(c) },
                                { label: 'Delete', icon: 'trash', danger: true, disabled: list.length < 2, onClick: () => setDel(c) },
                            ]}
                        />
                    </div>
                ))}
            </div>
            {edit && <CategoryModal c={edit} onClose={() => setEdit(null)} onSaved={setList} />}
            {del && <DeleteCategoryModal c={del} all={list} onClose={() => setDel(null)} onDone={setList} />}
        </Section>
    );
}

/* ------------------------------------------------------------------ members */

function BanModal({ m, onClose, onDone }: { m: AdminMember; onClose: () => void; onDone: (m: AdminMember) => void }) {
    const [hours, setHours] = useState(24);
    const [perm, setPerm] = useState(false);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const opts: [number, string][] = [[1, '1 hour'], [24, '1 day'], [72, '3 days'], [168, '1 week'], [720, '30 days']];
    return (
        <Modal
            title={`Mute or ban ${m.username}`}
            text={'They can still read the forum, but can not post, reply or edit.'}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
                    <Btn danger icon={'ban'} busy={busy} onClick={() => {
                        setBusy(true);
                        saveMember(m.id, perm ? { ban: 'permanent', reason } : { ban: 'hours', hours, reason })
                            .then((r) => { onDone(r.member); toast.success(perm ? `${m.username} is banned from the forum.` : `${m.username} is muted.`); onClose(); })
                            .catch((e) => toast.error(errorText(e)))
                            .finally(() => setBusy(false));
                    }}>{perm ? 'Ban for good' : 'Mute'}</Btn>
                </>
            }
        >
            <div className={'nx-fra-banopts'}>
                {opts.map(([h, label]) => (
                    <button key={h} type={'button'} className={!perm && hours === h ? 'on' : ''} onClick={() => { setPerm(false); setHours(h); }}>{label}</button>
                ))}
                <button type={'button'} className={'is-perm' + (perm ? ' on' : '')} onClick={() => setPerm(true)}>Permanent</button>
            </div>
            <Field label={'Reason'} hint={'Shown to the user when they try to post.'}>
                <input className={'esp-input'} value={reason} maxLength={255} onChange={(e) => setReason(e.target.value)} placeholder={'e.g. Insulting other members'} />
            </Field>
        </Modal>
    );
}

function MemberRow({ m, onChange }: { m: AdminMember; onChange: (m: AdminMember) => void }) {
    const [title, setTitle] = useState(m.title);
    const [banning, setBanning] = useState(false);
    useEffect(() => setTitle(m.title), [m.title]);
    const save = (data: Parameters<typeof saveMember>[1], ok?: string) =>
        saveMember(m.id, data).then((r) => { onChange(r.member); if (ok) toast.success(ok); }).catch((e) => toast.error(errorText(e)));
    const auto = m.staff && m.verified && !m.manualVerified;

    return (
        <div className={'nx-fra-member' + (m.ban ? ' is-banned' : '')}>
            <Avatar user={m} size={38} />
            <span className={'nx-fra-member-main'}>
                <AuthorName user={m} />
                <small>{m.email}{m.name ? ` · ${m.name}` : ''} · {m.posts} posts{m.flags ? ` · ${m.flags} blocked` : ''}</small>
                {m.ban && (
                    <em className={'nx-fra-banned'}>
                        <Fa icon={'ban'} /> {m.ban.permanent ? 'Banned' : `Muted until ${fullDate(m.ban.until)}`}{m.ban.reason ? `: ${m.ban.reason}` : ''}
                    </em>
                )}
            </span>
            <label className={'nx-fra-member-title'}>
                <input
                    className={'esp-input'}
                    value={title}
                    maxLength={32}
                    placeholder={'Title (e.g. Helper)'}
                    onChange={(e) => setTitle(e.target.value)}
                    onBlur={() => title !== m.title && save({ title }, 'Title saved.')}
                    onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
                />
            </label>
            <span className={'nx-fra-member-ver'} title={auto ? 'Admins are verified automatically (Settings tab)' : undefined}>
                <VerifiedBadge size={18} color={m.verified ? undefined : '#71717a'} />
                <Toggle on={m.verified} disabled={auto} label={'Verified'} onChange={(v) => save({ verified: v }, v ? `${m.username} is verified.` : 'Badge removed.')} />
            </span>
            <span className={'nx-fra-member-act'}>
                {m.ban ? (
                    <Btn icon={'unlock'} onClick={() => save({ ban: 'none' }, 'Ban lifted.')}>Lift</Btn>
                ) : (
                    <Btn icon={'ban'} disabled={m.staff} title={m.staff ? 'Admins can not be banned' : undefined} onClick={() => setBanning(true)}>Mute / ban</Btn>
                )}
            </span>
            {banning && <BanModal m={m} onClose={() => setBanning(false)} onDone={onChange} />}
        </div>
    );
}

function MembersTab({ initial }: { initial: string }) {
    const [q, setQ] = useState(initial);
    const [list, setList] = useState<AdminMember[] | null>(null);
    const [error, setError] = useState<unknown>(null);
    useEffect(() => {
        const t = setTimeout(() => listMembers(q.trim()).then((r) => { setList(r.members); setError(null); }).catch(setError), q ? 250 : 0);
        return () => clearTimeout(t);
    }, [q]);
    return (
        <Section icon={'users'} title={'Members'} text={'Give the verified badge and a title to members you trust, mute or ban users. Without a search: admins, verified, titled and banned members.'}>
            <label className={'nx-fr-search is-wide'}>
                <Fa icon={'magnifying-glass'} />
                <input type={'search'} value={q} onChange={(e) => setQ(e.target.value)} placeholder={'Search by username, e-mail or name…'} />
            </label>
            {error ? (
                <Empty icon={'triangle-exclamation'} title={'Could not load the members'} text={errorText(error)} />
            ) : !list ? (
                <Skeleton rows={4} />
            ) : list.length === 0 ? (
                <Empty icon={'user-slash'} title={q ? 'No user found' : 'Nobody here yet'} text={q ? 'Try another name or e-mail.' : 'Search for a user to verify, title or ban them.'} />
            ) : (
                <div className={'nx-fra-members'}>
                    {list.map((m) => <MemberRow key={m.id} m={m} onChange={(n) => setList((l) => l?.map((x) => (x.id === n.id ? n : x)) ?? l)} />)}
                </div>
            )}
        </Section>
    );
}

/* ------------------------------------------------------------------ reports + blocked */

function ReportsTab({ go, onCount }: { go: Go; onCount: (n: number) => void }) {
    const [status, setStatus] = useState<'open' | 'closed'>('open');
    const [list, setList] = useState<ForumReport[] | null>(null);
    const load = useCallback(() => listReports(status).then((r) => { setList(r.reports); if (status === 'open') onCount(r.reports.length); }).catch((e) => toast.error(errorText(e))), [status, onCount]);
    useEffect(() => { setList(null); load(); }, [load]);
    const act = (r: ForumReport, action: 'dismiss' | 'delete') => handleReport(r.id, action).then(() => { toast.success(action === 'delete' ? 'Content deleted.' : 'Report dismissed.'); load(); }).catch((e) => toast.error(errorText(e)));
    return (
        <Section
            icon={'flag'}
            title={'Reports'}
            text={'Posts members reported to the team.'}
            aside={
                <div className={'nx-tk-seg'}>
                    <button type={'button'} className={status === 'open' ? 'on' : ''} onClick={() => setStatus('open')}>Open</button>
                    <button type={'button'} className={status === 'closed' ? 'on' : ''} onClick={() => setStatus('closed')}>Handled</button>
                </div>
            }
        >
            {!list ? (
                <Skeleton rows={3} />
            ) : !list.length ? (
                <Empty icon={'circle-check'} title={status === 'open' ? 'No open reports' : 'Nothing handled yet'} text={status === 'open' ? 'All good in the forum.' : undefined} />
            ) : (
                <div className={'nx-fra-reports'}>
                    {list.map((r) => (
                        <article key={r.id} className={'nx-fra-report'}>
                            <header>
                                <span><Fa icon={'flag'} /> <strong>{r.reason}</strong></span>
                                <small>by <AuthorName user={r.reporter} small chips={false} /> · {ago(r.createdAt)}</small>
                            </header>
                            <div className={'nx-fra-report-content'}>
                                <span className={'nx-fra-report-where'}>{r.postId ? 'Reply in' : 'Thread'} “{r.title}” — <AuthorName user={r.author} small chips={false} /></span>
                                <p>{r.content || <em>(deleted)</em>}</p>
                            </div>
                            <footer>
                                <Btn icon={'arrow-up-right-from-square'} onClick={() => go({ forum: '1', t: String(r.threadId) })}>Open</Btn>
                                {r.status === 'open' && (
                                    <>
                                        <Btn icon={'check'} onClick={() => act(r, 'dismiss')}>Dismiss</Btn>
                                        <Btn danger icon={'trash'} onClick={async () => { if (await askConfirm({ title: r.postId ? 'Delete this reply?' : 'Delete the whole thread?', tone: 'danger', confirm: 'Delete', icon: 'trash' })) act(r, 'delete'); }}>
                                            Delete {r.postId ? 'reply' : 'thread'}
                                        </Btn>
                                    </>
                                )}
                            </footer>
                        </article>
                    ))}
                </div>
            )}
        </Section>
    );
}

function BlockedTab({ go }: { go: Go }) {
    const [list, setList] = useState<ForumFlag[] | null>(null);
    const load = useCallback(() => listFlags().then((r) => setList(r.flags)).catch((e) => toast.error(errorText(e))), []);
    useEffect(() => { load(); }, [load]);
    return (
        <Section
            icon={'shield-halved'}
            title={'Stopped by the Filter'}
            text={'The last 200 posts the word filter did not let through. Nothing of it was published.'}
            aside={list && list.length > 0 ? <Btn icon={'broom'} onClick={async () => { if (await askConfirm({ title: 'Clear the list?', text: 'This also resets the counters of the automatic mute.', confirm: 'Clear' })) clearFlags().then(load); }}>Clear</Btn> : undefined}
        >
            {!list ? (
                <Skeleton rows={3} />
            ) : !list.length ? (
                <Empty icon={'face-smile'} title={'Nothing stopped yet'} text={'Your community is friendly.'} />
            ) : (
                <div className={'nx-fra-flags'}>
                    {list.map((f) => (
                        <div key={f.id} className={'nx-fra-flag'}>
                            <Avatar user={f.user} size={30} />
                            <span>
                                <span className={'nx-fra-flag-top'}>
                                    <AuthorName user={f.user} small chips={false} />
                                    <small>{ago(f.createdAt)}</small>
                                    <span className={'nx-fra-words'}>{f.words.map((w) => <code key={w}>{w}</code>)}</span>
                                </span>
                                <p>{f.excerpt}</p>
                            </span>
                            {f.user && <Btn icon={'user-shield'} onClick={() => go({ forum: 'admin', tab: 'members', q: f.user!.username })}>Member</Btn>}
                        </div>
                    ))}
                </div>
            )}
        </Section>
    );
}

/* ------------------------------------------------------------------ page */

export default function ForumAdmin() {
    const navigate = useNavigate();
    const params = queryParams();
    const initialTab = (params.get('tab') as Tab) || 'settings';
    const [tab, setTabState] = useState<Tab>(['settings', 'filter', 'categories', 'members', 'reports', 'blocked'].includes(initialTab) ? initialTab : 'settings');
    const [data, setData] = useState<ForumAdminData | null>(null);
    const [error, setError] = useState<unknown>(null);
    const [s, setS] = useState<ForumSettings | null>(null);
    const [saving, setSaving] = useState(false);
    const [reports, setReports] = useState(0);

    const go: Go = useCallback((p) => goQuery(navigate as never, p), [navigate]);
    const setTab = (t: Tab) => {
        setTabState(t);
        const q = queryParams();
        q.set('tab', t);
        if (t !== 'members') q.delete('q');
        window.history.replaceState(null, '', `/?${q}`);
    };

    useEffect(() => {
        document.title = 'Forum | Admin';
        getForumAdmin().then((d) => { setData(d); setS(d.settings); setReports(d.stats.reports); }).catch(setError);
    }, []);

    const dirty = useMemo(() => Boolean(data && s && JSON.stringify(data.settings) !== JSON.stringify(s)), [data, s]);
    const set = useCallback((p: Partial<ForumSettings>) => setS((cur) => (cur ? { ...cur, ...p } : cur)), []);
    const save = () => {
        if (!s || !data) return;
        setSaving(true);
        saveForumSettings(s)
            .then((r) => { setData({ ...data, settings: r.settings }); setS(r.settings); toast.success('Forum settings saved.'); })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setSaving(false));
    };

    if (error) return <div className={'nx-page'}><Empty icon={'triangle-exclamation'} title={'Could not load the forum settings'} text={errorText(error)} /></div>;
    if (!data || !s) return <div className={'nx-page'}><Skeleton rows={6} /></div>;

    const tabs: [Tab, string, string, ReactNode?][] = [
        ['settings', 'Settings', 'sliders'],
        ['filter', 'Word Filter', 'shield-halved'],
        ['categories', 'Categories', 'folder-tree'],
        ['members', 'Members', 'users'],
        ['reports', 'Reports', 'flag', reports > 0 ? <b className={'nx-fra-badge'}>{reports}</b> : null],
        ['blocked', 'Blocked', 'ban', data.stats.flags > 0 ? <b className={'nx-fra-badge is-soft'}>{data.stats.flags}</b> : null],
    ];

    return (
        <div className={'nx-page nx-fra'}>
            <header className={'nx-mt-head'}>
                <span className={'nx-mt-head-icon'} style={{ background: s.badge_color }}>
                    <Fa icon={'comments'} />
                </span>
                <div>
                    <h1>Forum</h1>
                    <p>Settings of the Community Forum: who may post, pictures, the word filter, categories, the verified badge, members, reports.</p>
                </div>
                <div className={'nx-fra-head-act'}>
                    {data.enabled ? (
                        <Btn icon={'arrow-up-right-from-square'} onClick={() => go({ forum: '1' })}>Open forum</Btn>
                    ) : (
                        <a className={'nx-fra-off'} href={'/nexora/editor'}><Fa icon={'power-off'} /> The addon is off. Turn it on in Theme Editor → Addons → Community Forum</a>
                    )}
                </div>
            </header>

            <div className={'nx-fra-stats'}>
                <span><strong>{data.stats.threads}</strong><small>threads</small></span>
                <span><strong>{data.stats.posts}</strong><small>replies</small></span>
                <span><strong>{data.stats.verified}</strong><small>verified members</small></span>
                <span className={data.stats.banned ? 'is-warn' : ''}><strong>{data.stats.banned}</strong><small>muted / banned</small></span>
                <span className={data.stats.flags ? 'is-warn' : ''}><strong>{data.stats.flags}</strong><small>blocked today</small></span>
            </div>

            <nav className={'nx-px-tabs'} role={'tablist'}>
                {tabs.map(([k, label, icon, extra]) => (
                    <button key={k} type={'button'} role={'tab'} aria-selected={tab === k} className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>
                        <Fa icon={icon} />
                        <span>{label}</span>
                        {extra}
                    </button>
                ))}
            </nav>

            {tab === 'settings' && <SettingsTab s={s} set={set} />}
            {tab === 'filter' && <FilterTab s={s} set={set} langs={data.languages} />}
            {tab === 'categories' && <CategoriesTab list={data.categories} setList={(l) => setData({ ...data, categories: l })} go={go} />}
            {tab === 'members' && <MembersTab initial={params.get('q') ?? ''} />}
            {tab === 'reports' && <ReportsTab go={go} onCount={setReports} />}
            {tab === 'blocked' && <BlockedTab go={go} />}

            {(tab === 'settings' || tab === 'filter') && (
                <div className={'nx-fra-savebar' + (dirty ? ' is-dirty' : '')}>
                    <span>{dirty ? <><Fa icon={'circle-exclamation'} /> Unsaved changes</> : <><Fa icon={'circle-check'} /> All changes saved</>}</span>
                    <Btn onClick={() => setS(data.settings)} disabled={!dirty || saving}>Discard</Btn>
                    <Btn primary icon={'floppy-disk'} busy={saving} disabled={!dirty} onClick={save}>Save</Btn>
                </div>
            )}
        </div>
    );
}
