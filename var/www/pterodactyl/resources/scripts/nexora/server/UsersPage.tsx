/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:6c026b5174
 */
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { can, request } from '@/nexora/dashboard/api';
import { useServerDetails } from '@/nexora/useServer';
import { askConfirm } from '@/nexora/dialog';
import { Bar, Btn, Card, Empty, ErrorRow, Field, Kebab, Modal, Skeleton, clientApi, errorText, fullDate } from '@/nexora/server/ui';

interface Subuser {
    attributes: { uuid: string; username: string; email: string; image: string; '2fa_enabled': boolean; created_at: string; permissions: string[] };
}

type Catalogue = Record<string, { description: string; keys: Record<string, string> }>;

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const nice = (s: string) => s.replace(/[-_]/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

/** Users (subusers): /server/<id>/users */
export default function UsersPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const { data: server } = useServerDetails(id);
    const p = server?.permissions;
    const key = ['nexora', 'subusers', id];
    const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: key, queryFn: () => request<{ data: Subuser[] }>('GET', clientApi(id, '/users')) });
    const [editing, setEditing] = useState<Subuser | 'new' | null>(null);

    const users = data?.data ?? [];
    const reload = () => queryClient.invalidateQueries({ queryKey: key });

    const remove = async (u: Subuser) => {
        const ok = await askConfirm({ title: `Remove ${u.attributes.email}?`, text: 'They lose access to this server right away.', tone: 'danger', confirm: 'Remove' });
        if (!ok) return;
        request('DELETE', clientApi(id, `/users/${u.attributes.uuid}`))
            .then(() => {
                toast.success('User removed.');
                reload();
            })
            .catch((e) => toast.error(errorText(e)));
    };

    return (
        <div className={'nx-page'}>
            <Card>
                <Bar title={'Users'} sub={'People who can manage this server, each with their own permissions.'}>
                    {can(p, 'user.create') && (
                        <Btn icon={'user-plus'} primary onClick={() => setEditing('new')}>
                            Add user
                        </Btn>
                    )}
                </Bar>
                <div className={'esp-th esp-usr'}>
                    <span className={'is-main'}>User</span>
                    <span>Permissions</span>
                    <span className={'esp-right'}>Added</span>
                    <span />
                </div>
                {isLoading && <Skeleton rows={2} />}
                {isError && <ErrorRow error={error} retry={() => refetch()} />}
                {data && users.length === 0 && <Empty icon={'users'} title={'No users yet'} text={'Add someone by their e-mail to let them help manage this server.'} />}
                {users.map((u) => {
                    const a = u.attributes;
                    return (
                        <div key={a.uuid} className={'esp-tr esp-usr'}>
                            <div className={'esp-usr-who'}>
                                {a.image ? <img src={a.image} alt={''} /> : <span>{(a.username || a.email).slice(0, 1).toUpperCase()}</span>}
                                <div className={'esp-cell-main'}>
                                    <strong>
                                        {a.username || a.email}
                                        {a['2fa_enabled'] && <span className={'esp-tag is-ok'}>2FA</span>}
                                    </strong>
                                    <small>{a.email}</small>
                                </div>
                            </div>
                            <span className={'esp-muted'}>{((n) => `${n} ${n === 1 ? 'permission' : 'permissions'}`)(a.permissions.filter((x) => x !== 'websocket.connect').length)}</span>
                            <span className={'esp-right esp-muted'}>{a.created_at ? new Date(a.created_at).toLocaleDateString() : ''}</span>
                            <Kebab
                                items={[
                                    { label: 'Edit permissions', icon: 'pen', hidden: !can(p, 'user.update'), onClick: () => setEditing(u) },
                                    { label: 'Remove', icon: 'trash-can', danger: true, hidden: !can(p, 'user.delete'), onClick: () => remove(u) },
                                ]}
                            />
                        </div>
                    );
                })}
            </Card>

            {editing && <UserModal id={id} user={editing === 'new' ? null : editing} mine={p} onClose={() => setEditing(null)} onSaved={reload} />}
        </div>
    );
}

function UserModal({ id, user, mine, onClose, onSaved }: { id: string; user: Subuser | null; mine?: string[]; onClose: () => void; onSaved: () => void }) {
    const { data, isLoading } = useQuery({
        queryKey: ['nexora', 'permission-catalogue'],
        queryFn: () => request<{ attributes: { permissions: Catalogue } }>('GET', '/api/client/permissions'),
        staleTime: 60 * 60_000,
    });
    const catalogue = data?.attributes.permissions ?? {};
    const [email, setEmail] = useState(user?.attributes.email ?? '');
    const [perms, setPerms] = useState<string[]>(user?.attributes.permissions ?? []);
    const [busy, setBusy] = useState(false);
    const [touched, setTouched] = useState(false);

    // Only permissions the current user has can be given away.
    const allowed = (perm: string) => !mine || mine.includes('*') || mine.includes(perm);
    const groups = useMemo(
        () =>
            (Object.entries(catalogue) as [string, Catalogue[string]][]).map(([group, g]) => ({
                group,
                description: g.description,
                keys: (Object.entries(g.keys) as [string, string][]).map(([k, d]) => ({ key: `${group}.${k}`, label: k, description: d })),
            })),
        [catalogue],
    );

    const toggle = (perm: string) => setPerms((list) => (list.includes(perm) ? list.filter((x) => x !== perm) : [...list, perm]));
    const setGroup = (keys: string[], on: boolean) =>
        setPerms((list) => (on ? Array.from(new Set([...list, ...keys.filter(allowed)])) : list.filter((x) => !keys.includes(x) || !allowed(x))));

    const emailBad = !user && touched && !isEmail(email.trim());

    const submit = () => {
        setTouched(true);
        if (!user && !isEmail(email.trim())) return;
        setBusy(true);
        const req = user
            ? request('POST', clientApi(id, `/users/${user.attributes.uuid}`), { permissions: perms })
            : request('POST', clientApi(id, '/users'), { email: email.trim(), permissions: perms });
        req.then(() => {
            toast.success(user ? 'Permissions saved.' : 'User added. They can now see this server.');
            onSaved();
            onClose();
        })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusy(false));
    };

    return (
        <Modal
            wide
            title={user ? `Permissions of ${user.attributes.email}` : 'Add user'}
            text={user ? `Added ${fullDate(user.attributes.created_at)}` : 'They get an e-mail and can sign in with it. New e-mails get an account automatically.'}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <span className={'esp-muted esp-foot-left'}>{perms.filter((x) => x !== 'websocket.connect').length} selected</span>
                    <Btn onClick={onClose} disabled={busy}>
                        Cancel
                    </Btn>
                    <Btn primary busy={busy} onClick={submit}>
                        {user ? 'Save' : 'Add user'}
                    </Btn>
                </>
            }
        >
            {!user && (
                <Field label={'E-mail'} error={emailBad ? 'Enter a valid e-mail address.' : undefined}>
                    <input className={'esp-input'} type={'email'} value={email} autoFocus onChange={(e) => setEmail(e.target.value)} onBlur={() => email && setTouched(true)} placeholder={'friend@example.com'} />
                </Field>
            )}
            {isLoading && <span className={'nx-skel'} style={{ display: 'block', height: 120, marginTop: 16 }} />}
            <div className={'esp-perms'}>
                {groups.map((g) => {
                    const keys = g.keys.map((k) => k.key);
                    const on = keys.filter((k) => perms.includes(k)).length;
                    return (
                        <section key={g.group} className={'esp-perm-group'}>
                            <header>
                                <div>
                                    <strong>{nice(g.group)}</strong>
                                    <small>{g.description}</small>
                                </div>
                                <button type={'button'} className={'esp-link'} onClick={() => setGroup(keys, on < keys.length)}>
                                    {on < keys.length ? 'Select all' : 'Clear'}
                                </button>
                            </header>
                            <div className={'esp-perm-list'}>
                                {g.keys.map((k) => (
                                    <label key={k.key} className={'esp-perm' + (allowed(k.key) ? '' : ' is-locked')} title={allowed(k.key) ? k.description : 'You do not have this permission yourself.'}>
                                        <input type={'checkbox'} checked={perms.includes(k.key)} disabled={!allowed(k.key)} onChange={() => toggle(k.key)} />
                                        <span>
                                            <strong>{nice(k.label)}</strong>
                                            <small>{k.description}</small>
                                        </span>
                                    </label>
                                ))}
                            </div>
                        </section>
                    );
                })}
            </div>
        </Modal>
    );
}
