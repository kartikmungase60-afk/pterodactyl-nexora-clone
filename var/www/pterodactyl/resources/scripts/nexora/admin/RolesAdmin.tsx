/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:18ba7aba5d
 */
import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import PageHeader from '@/nexora/PageHeader';
import { askConfirm } from '@/nexora/dialog';
import { request } from '@/nexora/dashboard/api';
import { Modal, Toggle } from '@/nexora/server/ui';

/*
 * 1.8.22: Admin → Roles (/?roles=admin). Always on.
 * Administrator (every root admin, every permission) and User (everyone else) are built in; own roles like
 * Support, Moderator or VIP get a name, colour, icon and the permissions picked, and members.
 * 1.8.28: own roles can also hold Pterodactyl's own permissions: parts of the admin area and the server
 * permissions on every server (tabs "Admin Area" and "Servers" of the role editor).
 */

interface Role {
    id: number;
    name: string;
    color: string;
    icon: string;
    permissions: string[];
    sort: number;
    system: 'admin' | 'user' | null;
    members: number;
}

interface Perm {
    key: string;
    label: string;
    help: string;
    group: string;
    default: boolean;
}

interface AdminSection {
    key: string;
    label: string;
    help: string;
    root_only: boolean;
    actions: Record<string, string>;
}

interface ServerGroup {
    key: string;
    label: string;
    help: string;
    permissions: { key: string; label: string; help: string }[];
}

interface PanelCatalog {
    admin: AdminSection[];
    server: ServerGroup[];
    patched: { admin: boolean; server: boolean };
}

interface Payload {
    ready: boolean;
    roles: Role[];
    permissions: Perm[];
    panel?: PanelCatalog;
}

type Tab = 'nexora' | 'admin' | 'server';

const ACTION_ORDER = ['read', 'create', 'update', 'delete'];
const ACTION_LABEL: Record<string, string> = { read: 'View', create: 'Create', update: 'Edit', delete: 'Delete' };

/** Pages of the admin area load more than their own part: turning a part on also turns on what its pages read. */
const NEEDS: Record<string, string[]> = {
    servers: ['admin:users.read', 'admin:nodes.read', 'admin:locations.read', 'admin:eggs.read', 'admin:allocations.read'],
    'server-databases': ['admin:servers.read', 'admin:database-hosts.read'],
    'server-mounts': ['admin:servers.read', 'admin:mounts.read'],
    'server-backups': ['admin:servers.read'],
    nodes: ['admin:locations.read'],
    allocations: ['admin:nodes.read'],
    'database-hosts': ['admin:nodes.read', 'admin:locations.read'],
    'egg-variables': ['admin:eggs.read'],
    mounts: ['admin:eggs.read', 'admin:nodes.read'],
};

const isPanelKey = (k: string) => k.startsWith('admin:') || k.startsWith('server:');

interface Member {
    id: number;
    username: string;
    email: string;
    name: string;
    admin: boolean;
    avatar: string;
    role_id?: number | null;
}

const COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef', '#ec4899', '#64748b'];
const ICONS = ['user', 'headset', 'gavel', 'star', 'crown', 'gem', 'shield', 'code', 'bolt', 'heart', 'rocket', 'hammer', 'user-tie', 'user-astronaut', 'handshake', 'fire'];
const PRESETS: { name: string; color: string; icon: string; perms: string[] }[] = [
    { name: 'Support', color: '#06b6d4', icon: 'headset', perms: ['tickets.create', 'tickets.staff', 'forum.post', 'ai.use', 'free.claim', 'billing.order', 'website.review'] },
    { name: 'Moderator', color: '#8b5cf6', icon: 'gavel', perms: ['tickets.create', 'forum.post', 'forum.moderate', 'ai.use', 'free.claim', 'billing.order', 'website.review'] },
    { name: 'VIP', color: '#eab308', icon: 'crown', perms: ['tickets.create', 'forum.post', 'ai.use', 'free.claim', 'billing.order', 'website.review'] },
    { name: 'Restricted', color: '#64748b', icon: 'user-lock', perms: ['tickets.create'] },
];

const api = {
    load: () => request<Payload>('GET', '/nexora/api/admin/roles'),
    save: (r: Partial<Role>) => request<Payload & { role: Role }>('POST', '/nexora/api/admin/roles', { id: r.id, name: r.name, color: r.color, icon: r.icon, permissions: r.permissions }),
    remove: (id: number) => request<Payload>('POST', `/nexora/api/admin/roles/${id}/delete`),
    order: (ids: number[]) => request<Payload>('POST', '/nexora/api/admin/roles/order', { order: ids }),
    members: (id: number, q: string, page: number) =>
        request<{ members: Member[]; total: number; page: number; pages: number }>('GET', `/nexora/api/admin/roles/${id}/members?q=${encodeURIComponent(q)}&page=${page}`),
    find: (q: string) => request<{ users: Member[] }>('GET', `/nexora/api/admin/roles/users?q=${encodeURIComponent(q)}`),
    add: (id: number, users: number[]) => request<Payload & { added: number }>('POST', `/nexora/api/admin/roles/${id}/members`, { users }),
};

function Badge({ role }: { role: Pick<Role, 'name' | 'color' | 'icon'> }) {
    return (
        <span className={'nx-role-badge'} style={{ '--nx-role': role.color || '#64748b' } as CSSProperties}>
            <Fa icon={role.icon || 'user'} /> {role.name || 'New role'}
        </span>
    );
}

function Editor({ role, perms, panel, onSaved, onClose }: { role: Partial<Role>; perms: Perm[]; panel?: PanelCatalog; onSaved: (p: Payload) => void; onClose: () => void }) {
    const [form, setForm] = useState<Partial<Role>>(() => ({ color: '#3b82f6', icon: 'user', permissions: perms.filter((p) => p.default).map((p) => p.key), ...role }));
    const [busy, setBusy] = useState(false);
    const [tab, setTab] = useState<Tab>('nexora');
    const locked = form.system === 'admin';
    // The built-in User role is everyone: it never gets the panel's admin or server permissions.
    const panelTabs = form.system !== 'user' && Boolean(panel && (panel.admin.length || panel.server.length));
    const list = form.permissions ?? [];
    const adminCount = locked ? -1 : list.filter((k) => k.startsWith('admin:')).length;
    const serverCount = locked ? -1 : list.filter((k) => k.startsWith('server:')).length;
    const setMany = (keys: string[], on: boolean) =>
        setForm((f) => {
            const cur = new Set(f.permissions ?? []);
            keys.forEach((k) => (on ? cur.add(k) : cur.delete(k)));
            return { ...f, permissions: [...cur] };
        });
    /** An admin area permission, with what its pages need (on) or what can not work without it (off). */
    const flipAdmin = (section: AdminSection, action: string, on: boolean) => {
        const key = section.actions[action];
        if (!key) return;
        if (on) {
            const extra = [...(action !== 'read' && section.actions.read ? [section.actions.read] : []), ...(NEEDS[section.key] ?? [])].filter((k) => !list.includes(k));
            setMany([key, ...extra], true);
            if (extra.length) toast.message(`Also turned on: ${extra.map((k) => labelOf(k)).join(', ')}`, { description: 'The pages of this part load them.' });
        } else if (action === 'read') {
            setMany(Object.values(section.actions), false);
        } else {
            setMany([key], false);
        }
    };
    const labelOf = (key: string) => {
        const m = /^admin:([a-z0-9-]+)\.([a-z0-9_-]+)$/.exec(key);
        const sec = panel?.admin.find((a) => a.key === m?.[1]);
        return m ? `${ACTION_LABEL[m[2]] ?? m[2]} ${sec?.label ?? m[1]}` : key;
    };
    const columns = useMemo(() => {
        const extra = new Set<string>();
        (panel?.admin ?? []).filter((a) => !a.root_only).forEach((a) => Object.keys(a.actions).forEach((k) => !ACTION_ORDER.includes(k) && extra.add(k)));
        return [...ACTION_ORDER, ...extra];
    }, [panel]);
    const grantable = (panel?.admin ?? []).filter((a) => !a.root_only);
    const allServer = (panel?.server ?? []).flatMap((g) => g.permissions.map((p) => p.key));
    const readOnlyServer = allServer.filter((k) => /\.(read|read-content|console|connect)$/.test(k) || k === 'server:activity.read');
    const groups = useMemo(() => [...new Set(perms.map((p) => p.group))], [perms]);
    const has = (k: string) => locked || (form.permissions ?? []).includes(k);
    const flip = (k: string, on: boolean) => setForm((f) => ({ ...f, permissions: on ? [...new Set([...(f.permissions ?? []), k])] : (f.permissions ?? []).filter((x) => x !== k) }));

    const save = () => {
        setBusy(true);
        api.save(form)
            .then((p) => {
                onSaved(p);
                toast.success(form.id ? 'Role saved.' : `Role "${p.role.name}" created.`);
                onClose();
            })
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setBusy(false));
    };

    return (
        <Modal
            wide
            title={form.id ? `Edit ${role.name}` : 'New role'}
            text={form.system === 'user' ? 'Everyone without another role has these permissions.' : locked ? 'Administrators always have every permission.' : 'Pick what members of this role can see and use.'}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <button type={'button'} className={'nx-btn'} onClick={onClose} disabled={busy}>
                        Cancel
                    </button>
                    {!locked && (
                        <button type={'button'} className={'nx-btn nx-btn-primary'} onClick={save} disabled={busy || !(form.name ?? '').trim()}>
                            <Fa icon={busy ? 'circle-notch' : 'check'} className={busy ? 'fa-spin' : undefined} /> {form.id ? 'Save' : 'Create role'}
                        </button>
                    )}
                </>
            }
        >
            <div className={'nx-role-edit'}>
                {!form.id && (
                    <div className={'nx-role-presets'}>
                        <span>Start from</span>
                        {PRESETS.map((p) => (
                            <button key={p.name} type={'button'} className={'nx-role-chip'} onClick={() => setForm((f) => ({ ...f, name: p.name, color: p.color, icon: p.icon, permissions: [...p.perms, ...(f.permissions ?? []).filter(isPanelKey)] }))}>
                                <Fa icon={p.icon} /> {p.name}
                            </button>
                        ))}
                    </div>
                )}
                <div className={'nx-role-top'}>
                    <label className={'nx-bulk-field'}>
                        <span>Name</span>
                        <input type={'text'} maxLength={40} value={form.name ?? ''} disabled={form.system !== null && form.system !== undefined} placeholder={'Support, Moderator, VIP…'} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
                    </label>
                    <div className={'nx-role-preview'}>
                        <span>Badge</span>
                        <Badge role={{ name: form.name ?? '', color: form.color ?? '', icon: form.icon ?? '' }} />
                    </div>
                </div>
                {!form.system && (
                    <>
                        <div className={'nx-role-pick'}>
                            <span>Colour</span>
                            <div>
                                {COLORS.map((c) => (
                                    <button key={c} type={'button'} className={'nx-role-color'} data-on={form.color === c || undefined} style={{ background: c }} onClick={() => setForm((f) => ({ ...f, color: c }))} aria-label={c} />
                                ))}
                                <input type={'color'} value={form.color ?? '#3b82f6'} onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))} aria-label={'Own colour'} />
                            </div>
                        </div>
                        <div className={'nx-role-pick'}>
                            <span>Icon</span>
                            <div>
                                {ICONS.map((i) => (
                                    <button key={i} type={'button'} className={'nx-role-icon'} data-on={form.icon === i || undefined} onClick={() => setForm((f) => ({ ...f, icon: i }))} aria-label={i}>
                                        <Fa icon={i} />
                                    </button>
                                ))}
                            </div>
                        </div>
                    </>
                )}
                {panelTabs && (
                    <div className={'nx-role-tabs'} role={'tablist'}>
                        <button type={'button'} role={'tab'} data-on={tab === 'nexora' || undefined} onClick={() => setTab('nexora')}>
                            <Fa icon={'wand-magic-sparkles'} /> Features
                        </button>
                        {Boolean(panel?.admin.length) && (
                            <button type={'button'} role={'tab'} data-on={tab === 'admin' || undefined} onClick={() => setTab('admin')}>
                                <Fa icon={'shield-halved'} /> Admin Area {adminCount !== 0 && <em>{adminCount < 0 ? 'all' : adminCount}</em>}
                            </button>
                        )}
                        {Boolean(panel?.server.length) && (
                            <button type={'button'} role={'tab'} data-on={tab === 'server' || undefined} onClick={() => setTab('server')}>
                                <Fa icon={'server'} /> Servers {serverCount !== 0 && <em>{serverCount < 0 ? 'all' : serverCount}</em>}
                            </button>
                        )}
                    </div>
                )}

                {tab === 'admin' && panel && (
                    <div className={'nx-role-panel'}>
                        <p className={'nx-role-intro'}>
                            {locked
                                ? 'Administrators always have the whole admin area.'
                                : "Members get these parts of the panel's admin area. Settings, API keys, extensions and themes always stay with root administrators, and members can never make anyone an administrator or change one."}
                        </p>
                        {!panel.patched.admin && (
                            <p className={'nx-bulk-note'}>
                                <Fa icon={'triangle-exclamation'} /> The panel files are not prepared for this yet, so these permissions do nothing. Run the Nexora installer again to turn them on.
                            </p>
                        )}
                        {!locked && (
                            <div className={'nx-role-presets'}>
                                <span>Quick</span>
                                <button type={'button'} className={'nx-role-chip'} onClick={() => setMany(grantable.map((a) => a.actions.read).filter(Boolean), true)}>
                                    <Fa icon={'eye'} /> View everything
                                </button>
                                <button type={'button'} className={'nx-role-chip'} onClick={() => setMany(grantable.flatMap((a) => Object.values(a.actions)), true)}>
                                    <Fa icon={'check-double'} /> Everything allowed
                                </button>
                                <button type={'button'} className={'nx-role-chip'} onClick={() => setMany((panel.admin ?? []).flatMap((a) => Object.values(a.actions)), false)}>
                                    <Fa icon={'eraser'} /> None
                                </button>
                            </div>
                        )}
                        <div className={'nx-role-matrix'} style={{ '--nx-cols': columns.length } as CSSProperties}>
                            <div className={'nx-role-mrow is-head'}>
                                <span>Part</span>
                                {columns.map((c) => (
                                    <span key={c}>{ACTION_LABEL[c] ?? c}</span>
                                ))}
                            </div>
                            {panel.admin.map((a) => (
                                <div key={a.key} className={'nx-role-mrow'} data-root={a.root_only || undefined}>
                                    <span className={'nx-role-mname'}>
                                        <strong>
                                            {a.root_only && <Fa icon={'lock'} />} {a.label}
                                        </strong>
                                        {a.help && <small>{a.help}</small>}
                                    </span>
                                    {columns.map((c) => {
                                        const key = a.actions[c];
                                        if (!key) return <span key={c} className={'nx-role-cell is-none'} aria-hidden>–</span>;
                                        const always = a.key === 'version' && !a.root_only;
                                        const on = locked || always || (!a.root_only && list.includes(key));
                                        return (
                                            <span key={c} className={'nx-role-cell'}>
                                                <button
                                                    type={'button'}
                                                    className={'nx-role-tick'}
                                                    data-on={on || undefined}
                                                    disabled={locked || a.root_only || always}
                                                    title={a.root_only ? 'Root administrators only' : always ? 'Always on' : `${ACTION_LABEL[c] ?? c} ${a.label}`}
                                                    aria-label={`${ACTION_LABEL[c] ?? c} ${a.label}`}
                                                    aria-pressed={on}
                                                    onClick={() => flipAdmin(a, c, !on)}
                                                >
                                                    <Fa icon={a.root_only && !locked ? 'lock' : 'check'} />
                                                </button>
                                            </span>
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {tab === 'server' && panel && (
                    <div className={'nx-role-panel'}>
                        <p className={'nx-role-intro'}>
                            {locked
                                ? 'Administrators can open and manage every server.'
                                : 'Members get these permissions on every server of the panel, like a subuser everywhere. Owners and subusers keep their own permissions. To find servers, also give View on Servers in the Admin Area tab.'}
                        </p>
                        {!panel.patched.server && (
                            <p className={'nx-bulk-note'}>
                                <Fa icon={'triangle-exclamation'} /> The panel files are not prepared for this yet, so these permissions do nothing. Run the Nexora installer again to turn them on.
                            </p>
                        )}
                        {!locked && (
                            <div className={'nx-role-presets'}>
                                <span>Quick</span>
                                <button type={'button'} className={'nx-role-chip'} onClick={() => setMany(readOnlyServer, true)}>
                                    <Fa icon={'eye'} /> Look only
                                </button>
                                <button type={'button'} className={'nx-role-chip'} onClick={() => setMany(allServer, true)}>
                                    <Fa icon={'check-double'} /> Full access
                                </button>
                                <button type={'button'} className={'nx-role-chip'} onClick={() => setMany(allServer, false)}>
                                    <Fa icon={'eraser'} /> None
                                </button>
                            </div>
                        )}
                        <div className={'nx-role-sgroups'}>
                            {panel.server.map((g) => {
                                const keys = g.permissions.map((p) => p.key);
                                const all = locked || keys.every((k) => list.includes(k));
                                return (
                                    <div key={g.key} className={'nx-role-group'}>
                                        <div className={'nx-role-ghead'}>
                                            <span>
                                                <strong>{g.label}</strong>
                                                {g.help && <small>{g.help}</small>}
                                            </span>
                                            {keys.length > 1 && <Toggle on={all} onChange={(v) => setMany(keys, v)} disabled={locked} label={`All of ${g.label}`} />}
                                        </div>
                                        {g.permissions.map((p) => (
                                            <div key={p.key} className={'nx-role-perm'} data-on={has(p.key) || undefined}>
                                                <span>
                                                    <strong>{p.label}</strong>
                                                    <small>{p.help}</small>
                                                </span>
                                                <Toggle on={has(p.key)} onChange={(v) => flip(p.key, v)} disabled={locked} label={p.label} />
                                            </div>
                                        ))}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {tab === 'nexora' && groups.map((g) => (
                    <div key={g} className={'nx-role-group'}>
                        <p>{g}</p>
                        {perms
                            .filter((p) => p.group === g)
                            .map((p) => (
                                <div key={p.key} className={'nx-role-perm'} data-on={has(p.key) || undefined}>
                                    <span>
                                        <strong>{p.label}</strong>
                                        <small>{p.help}</small>
                                    </span>
                                    <Toggle on={has(p.key)} onChange={(v) => flip(p.key, v)} disabled={locked} label={p.label} />
                                </div>
                            ))}
                    </div>
                ))}
                <p className={'nx-role-foot'}>
                    <Fa icon={'circle-info'} />{' '}
                    {form.system === 'user'
                        ? 'The User role is everyone without another role, so it only holds Nexora features. Give admin area or server permissions with an own role.'
                        : panelTabs
                          ? 'Features decide what Nexora features members can see and use. Admin Area and Servers are the panel\'s own permissions; every request is still checked by the panel.'
                          : 'Roles decide what Nexora features a user can see and use.'}
                </p>
            </div>
        </Modal>
    );
}

function Members({ role, current, onChanged, onClose }: { role: Role; current: Payload; onChanged: (p: Payload) => void; onClose: () => void }) {
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const [data, setData] = useState<{ members: Member[]; total: number; pages: number } | null>(null);
    const [find, setFind] = useState('');
    const [found, setFound] = useState<Member[]>([]);
    const [busy, setBusy] = useState(false);
    const canAdd = role.system !== 'admin';

    const load = () => api.members(role.id, q, page).then(setData).catch((e: Error) => toast.error(e.message));
    useEffect(() => {
        const t = setTimeout(load, 200);
        return () => clearTimeout(t);
    }, [q, page]);
    useEffect(() => {
        if (!canAdd || find.trim().length < 2) {
            setFound([]);
            return;
        }
        const t = setTimeout(() => api.find(find).then((d) => setFound(d.users)).catch(() => setFound([])), 250);
        return () => clearTimeout(t);
    }, [find]);

    const add = (ids: number[], label: string) => {
        setBusy(true);
        api.add(role.id, ids)
            .then((p) => {
                onChanged(p);
                toast.success(label);
                setFind('');
                setFound([]);
                load();
            })
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setBusy(false));
    };
    const userRoleId = (p: Payload) => p.roles.find((r) => r.system === 'user')?.id;

    return (
        <Modal wide title={<Badge role={role} />} text={role.system === 'admin' ? 'Every root administrator of the panel. Change it on Admin → Users → the user → Administrator.' : role.system === 'user' ? 'Everyone without another role.' : `${role.members} member${role.members === 1 ? '' : 's'}`} onClose={onClose} busy={busy}>
            <div className={'nx-role-members'}>
                {canAdd && role.system !== 'user' && (
                    <div className={'nx-role-add'}>
                        <label className={'nx-bulk-field'}>
                            <span>Add members</span>
                            <input type={'search'} value={find} placeholder={'Search by username or e-mail…'} onChange={(e) => setFind(e.target.value)} />
                        </label>
                        {found.length > 0 && (
                            <ul className={'nx-role-found'}>
                                {found.map((u) => (
                                    <li key={u.id}>
                                        <img src={u.avatar} alt={''} />
                                        <span>
                                            <strong>{u.username}</strong>
                                            <small>{u.email}</small>
                                        </span>
                                        {u.admin ? (
                                            <em>Administrator</em>
                                        ) : u.role_id === role.id ? (
                                            <em>Member</em>
                                        ) : (
                                            <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={busy} onClick={() => add([u.id], `${u.username} is now ${role.name}.`)}>
                                                <Fa icon={'plus'} /> Add
                                            </button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}
                <label className={'nx-bulk-field'}>
                    <span>{data ? `${data.total} member${data.total === 1 ? '' : 's'}` : 'Members'}</span>
                    <input
                        type={'search'}
                        value={q}
                        placeholder={'Filter…'}
                        onChange={(e) => {
                            setQ(e.target.value);
                            setPage(1);
                        }}
                    />
                </label>
                <ul className={'nx-role-list'}>
                    {(data?.members ?? []).map((u) => (
                        <li key={u.id}>
                            <img src={u.avatar} alt={''} />
                            <span>
                                <strong>{u.username}</strong>
                                <small>{u.email}</small>
                            </span>
                            {role.system === null && (
                                <button
                                    type={'button'}
                                    className={'nx-btn nx-btn-sm'}
                                    disabled={busy}
                                    title={'Back to the User role'}
                                    onClick={() => {
                                        const uid = userRoleId(current);
                                        if (!uid) return;
                                        setBusy(true);
                                        api.add(uid, [u.id])
                                            .then((p) => {
                                                onChanged(p);
                                                toast.success(`${u.username} is a normal user again.`);
                                                load();
                                            })
                                            .catch((e: Error) => toast.error(e.message))
                                            .finally(() => setBusy(false));
                                    }}
                                >
                                    <Fa icon={'user-minus'} /> Remove
                                </button>
                            )}
                        </li>
                    ))}
                    {data && data.members.length === 0 && <li className={'is-empty'}>{q ? 'Nobody matches.' : 'No members yet.'}</li>}
                </ul>
                {data && data.pages > 1 && (
                    <div className={'nx-role-pager'}>
                        <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={page <= 1} onClick={() => setPage(page - 1)}>
                            <Fa icon={'chevron-left'} />
                        </button>
                        <span>
                            {page} / {data.pages}
                        </span>
                        <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={page >= data.pages} onClick={() => setPage(page + 1)}>
                            <Fa icon={'chevron-right'} />
                        </button>
                    </div>
                )}
            </div>
        </Modal>
    );
}

export default function RolesAdmin() {
    const [data, setData] = useState<Payload | null>(null);
    const [failed, setFailed] = useState('');
    const [edit, setEdit] = useState<Partial<Role> | null>(null);
    const [members, setMembers] = useState<Role | null>(null);

    useEffect(() => {
        api.load()
            .then(setData)
            .catch((e: Error) => setFailed(e.message));
    }, []);

    if (failed) {
        return (
            <div className={'nx-page nx-roles'}>
                <p className={'nx-bulk-note'}>
                    <Fa icon={'triangle-exclamation'} /> {failed}
                </p>
            </div>
        );
    }
    if (!data) {
        return (
            <div className={'nx-page nx-roles'}>
                <p className={'nx-bulk-loading'}>
                    <Fa icon={'circle-notch'} className={'fa-spin'} /> Loading roles…
                </p>
            </div>
        );
    }

    // Always the fresh member count (the members window keeps its own copy).
    const fresh = (r: Role) => data.roles.find((x) => x.id === r.id) ?? r;
    const own = data.roles.filter((r) => r.system === null);
    const move = (id: number, dir: -1 | 1) => {
        const ids = own.map((r) => r.id);
        const i = ids.indexOf(id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= ids.length) return;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        api.order(ids).then(setData).catch((e: Error) => toast.error(e.message));
    };
    const remove = async (r: Role) => {
        if (!(await askConfirm({ title: `Delete the role ${r.name}?`, text: `Its ${r.members} member${r.members === 1 ? '' : 's'} go back to the User role.`, tone: 'danger', confirm: 'Delete role' }))) return;
        api.remove(r.id)
            .then((p) => {
                setData(p);
                toast.success('Role deleted.');
            })
            .catch((e: Error) => toast.error(e.message));
    };

    return (
        <div className={'nx-page nx-roles'}>
            <PageHeader
                icon={'user-tag'}
                title={'Roles'}
                description={'Ranks for your users: what each role can see and use, and the badge members get in the forum and the top bar.'}
                actions={
                    <button type={'button'} className={'nx-btn nx-btn-primary'} onClick={() => setEdit({ system: null })} disabled={!data.ready}>
                        <Fa icon={'plus'} /> New role
                    </button>
                }
            />
            {!data.ready && (
                <p className={'nx-bulk-note'}>
                    <Fa icon={'triangle-exclamation'} /> The roles tables are missing. Run <code>php artisan migrate</code> on the panel.
                </p>
            )}

            <div className={'nx-roles-grid'}>
                {data.roles.map((r) => {
                    const index = own.findIndex((x) => x.id === r.id);
                    return (
                        <article key={r.id} className={'nx-role-card'} style={{ '--nx-role': r.color || '#64748b' } as CSSProperties} data-system={r.system ?? undefined}>
                            <div className={'nx-role-card-head'}>
                                <span className={'nx-role-card-icon'}>
                                    <Fa icon={r.icon || 'user'} />
                                </span>
                                <div>
                                    <strong>{r.name}</strong>
                                    <small>
                                        {r.system === 'admin'
                                            ? 'Built in · every permission'
                                            : r.system === 'user'
                                              ? 'Built in · default for everyone'
                                              : `${r.permissions.filter((k) => !isPanelKey(k)).length} of ${data.permissions.length} features`}
                                    </small>
                                </div>
                                {r.system === null && (
                                    <span className={'nx-role-order'}>
                                        <button type={'button'} onClick={() => move(r.id, -1)} disabled={index <= 0} aria-label={'Move up'}>
                                            <Fa icon={'chevron-up'} />
                                        </button>
                                        <button type={'button'} onClick={() => move(r.id, 1)} disabled={index === own.length - 1} aria-label={'Move down'}>
                                            <Fa icon={'chevron-down'} />
                                        </button>
                                    </span>
                                )}
                            </div>
                            <ul className={'nx-role-perms'}>
                                {data.permissions.map((p) => (
                                    <li key={p.key} data-on={r.permissions.includes(p.key) || undefined} title={p.help}>
                                        <Fa icon={r.permissions.includes(p.key) ? 'check' : 'minus'} /> {p.label}
                                    </li>
                                ))}
                            </ul>
                            {(r.system === 'admin' || r.permissions.some(isPanelKey)) && (
                                <div className={'nx-role-scope'}>
                                    {(r.system === 'admin' || r.permissions.some((k) => k.startsWith('admin:'))) && (
                                        <span title={'Parts of the admin area'}>
                                            <Fa icon={'shield-halved'} /> Admin area · {r.system === 'admin' ? 'all' : r.permissions.filter((k) => k.startsWith('admin:')).length}
                                        </span>
                                    )}
                                    {(r.system === 'admin' || r.permissions.some((k) => k.startsWith('server:'))) && (
                                        <span title={'Server permissions on every server'}>
                                            <Fa icon={'server'} /> Servers · {r.system === 'admin' ? 'all' : r.permissions.filter((k) => k.startsWith('server:')).length}
                                        </span>
                                    )}
                                </div>
                            )}
                            <div className={'nx-role-card-foot'}>
                                <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => setMembers(r)}>
                                    <Fa icon={'users'} /> {r.members} member{r.members === 1 ? '' : 's'}
                                </button>
                                <span className={'nx-role-card-tools'}>
                                    <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => setEdit(r)} title={r.system === 'admin' ? 'View' : 'Edit'}>
                                        <Fa icon={r.system === 'admin' ? 'eye' : 'pen'} />
                                    </button>
                                    {r.system === null && (
                                        <button type={'button'} className={'nx-btn nx-btn-sm nx-role-del'} onClick={() => remove(r)} title={'Delete'} aria-label={'Delete role'}>
                                            <Fa icon={'trash-can'} />
                                        </button>
                                    )}
                                </span>
                            </div>
                        </article>
                    );
                })}
            </div>

            {edit && <Editor role={edit} perms={data.permissions} panel={data.panel} onSaved={setData} onClose={() => setEdit(null)} />}
            {members && <Members role={fresh(members)} current={data} onChanged={setData} onClose={() => setMembers(null)} />}
        </div>
    );
}
