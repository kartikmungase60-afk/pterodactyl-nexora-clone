/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:b5fc9d2d4a
 */
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import GameLogo from '@/nexora/GameLogo';
import { useCopy } from '@/nexora/clipboard';
import { can, request } from '@/nexora/dashboard/api';
import { getNexoraConfig } from '@/nexora/config';
import { useServerDetails } from '@/nexora/useServer';
import { Bar, Btn, Card, Empty, ErrorRow, Field as UiField, Kebab, Modal, Skeleton } from '@/nexora/server/ui';
import FivemConnect from '@/nexora/databases/FivemConnect';

/* Nexora databases page: /server/<id>/databases (panel client API underneath). */

interface ApiDatabase {
    object: string;
    attributes: {
        id: string;
        host: { address: string; port: number };
        name: string;
        username: string;
        connections_from: string;
        max_connections: number;
        relationships?: { password?: { attributes?: { password?: string } } };
    };
}

interface Db {
    id: string;
    name: string;
    short: string;
    host: string;
    realHost: string;
    port: number;
    username: string;
    password: string;
    remote: string;
    maxConnections: number;
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

const shortName = (name: string) => {
    const i = name.indexOf('_');
    return i === -1 ? name : name.slice(i + 1);
};

function toDb(d: ApiDatabase, publicHost: string): Db {
    const a = d.attributes;
    return {
        id: a.id,
        name: a.name,
        short: shortName(a.name),
        host: publicHost || a.host.address,
        realHost: a.host.address,
        port: a.host.port,
        username: a.username,
        password: a.relationships?.password?.attributes?.password ?? '',
        remote: a.connections_from,
        maxConnections: a.max_connections,
    };
}

const api = (server: string) => `/api/client/servers/${encodeURIComponent(server)}/databases`;

/* ------------------------------------------------------------------ connection strings */

/** Connection URL in the form oxmysql / mysql-async read from the mysql_connection_string convar. */
const fivemUrl = (d: Db, pw: string) =>
    `mysql://${encodeURIComponent(d.username)}:${encodeURIComponent(pw)}@${d.host}:${d.port}/${d.name}?charset=utf8mb4`;

const FORMATS: Record<string, { label: string; icon: string; brand?: boolean; lang: string; build: (d: Db, pw: string) => string }> = {
    jdbc: {
        label: 'JDBC',
        icon: 'java',
        brand: true,
        lang: 'Java / Minecraft plugins',
        build: (d, pw) => `jdbc:mysql://${d.host}:${d.port}/${d.name}?user=${encodeURIComponent(d.username)}&password=${encodeURIComponent(pw)}`,
    },
    url: {
        label: 'URL',
        icon: 'link',
        lang: 'mysql:// connection URL',
        build: (d, pw) => `mysql://${encodeURIComponent(d.username)}:${encodeURIComponent(pw)}@${d.host}:${d.port}/${d.name}`,
    },
    yaml: {
        label: 'Plugin config',
        icon: 'puzzle-piece',
        lang: 'YAML for LuckPerms, CoreProtect, Plan, LiteBans…',
        build: (d, pw) => `storage-method: mysql\ndata:\n  address: ${d.host}:${d.port}\n  database: ${d.name}\n  username: ${d.username}\n  password: '${pw.replace(/'/g, "''")}'`,
    },
    cli: {
        label: 'Terminal',
        icon: 'terminal',
        lang: 'mysql command line client',
        build: (d, pw) => `mysql -h ${d.host} -P ${d.port} -u ${d.username} -p'${pw.replace(/'/g, `'\\''`)}' ${d.name}`,
    },
    php: {
        label: 'PHP',
        icon: 'php',
        brand: true,
        lang: 'PHP (PDO)',
        build: (d, pw) =>
            `$pdo = new PDO(\n    'mysql:host=${d.host};port=${d.port};dbname=${d.name};charset=utf8mb4',\n    '${d.username}',\n    '${pw.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'\n);`,
    },
    node: {
        label: 'Node.js',
        icon: 'node-js',
        brand: true,
        lang: 'Node.js (mysql2)',
        build: (d, pw) =>
            `const db = await mysql.createConnection({\n  host: '${d.host}',\n  port: ${d.port},\n  user: '${d.username}',\n  password: ${JSON.stringify(pw)},\n  database: '${d.name}',\n});`,
    },
    python: {
        label: 'Python',
        icon: 'python',
        brand: true,
        lang: 'Python (PyMySQL)',
        build: (d, pw) =>
            `db = pymysql.connect(\n    host="${d.host}",\n    port=${d.port},\n    user="${d.username}",\n    password=${JSON.stringify(pw)},\n    database="${d.name}",\n)`,
    },
    fivem: {
        label: 'FiveM',
        icon: 'gamepad',
        lang: 'server.cfg (oxmysql, mysql-async, ghmattimysql)',
        build: (d, pw) => `set mysql_connection_string "${fivemUrl(d, pw)}"`,
    },
    env: {
        label: '.env',
        icon: 'file-lines',
        lang: 'Environment variables',
        build: (d, pw) => `DB_HOST=${d.host}\nDB_PORT=${d.port}\nDB_DATABASE=${d.name}\nDB_USERNAME=${d.username}\nDB_PASSWORD=${JSON.stringify(pw)}`,
    },
};

/* ------------------------------------------------------------------ pieces */

function Field({ label, value, copyKey, secret, mono = true }: { label: string; value: string; copyKey: string; secret?: boolean; mono?: boolean }) {
    const { copied, copy } = useCopy();
    const [show, setShow] = useState(false);
    const shown = secret && !show ? '•'.repeat(Math.min(Math.max(value.length, 8), 18)) : value;
    return (
        <div className={'nx-db-field'}>
            <span className={'nx-db-label'}>{label}</span>
            <div className={'nx-db-value'}>
                <span className={mono ? 'is-mono' : undefined} title={secret && !show ? undefined : value}>
                    {value ? shown : <em>hidden</em>}
                </span>
                {secret && value && (
                    <button type={'button'} className={'nx-db-btn'} onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide' : 'Show'}>
                        <Fa icon={show ? 'eye-slash' : 'eye'} />
                    </button>
                )}
                {value && (
                    <button type={'button'} className={'nx-db-btn' + (copied === copyKey ? ' is-done' : '')} onClick={() => copy(copyKey, value)} aria-label={`Copy ${label}`} title={'Copy'}>
                        <Fa icon={copied === copyKey ? 'check' : 'copy'} />
                    </button>
                )}
            </div>
        </div>
    );
}

export function ConnectionStrings({ db, formats }: { db: Db; formats: string[] }) {
    const list = formats.filter((f) => FORMATS[f]);
    const [tab, setTab] = useState(list[0] ?? 'jdbc');
    const [reveal, setReveal] = useState(false);
    const { copied, copy } = useCopy();
    const fmt = FORMATS[tab] ?? FORMATS.jdbc;
    const real = fmt.build(db, db.password || 'PASSWORD');
    const masked = db.password ? fmt.build(db, 'NEXORAPASSWORDMASK').split('NEXORAPASSWORDMASK').join('••••••••') : real;

    return (
        <div className={'nx-db-conn'}>
            <div className={'nx-db-tabs'} role={'tablist'}>
                {list.map((f) => (
                    <button key={f} type={'button'} role={'tab'} aria-selected={tab === f} data-active={tab === f} onClick={() => setTab(f)}>
                        {f === 'fivem' ? <GameLogo game={'fivem'} fallback={'gamepad'} className={'nx-db-fmt-logo'} /> : <Fa icon={FORMATS[f].icon} brand={FORMATS[f].brand} />} {FORMATS[f].label}
                    </button>
                ))}
            </div>
            <div className={'nx-db-code'}>
                <div className={'nx-db-code-head'}>
                    <span>{fmt.lang}</span>
                    <div>
                        {db.password && (
                            <button type={'button'} className={'nx-db-btn'} onClick={() => setReveal((v) => !v)} title={reveal ? 'Hide password' : 'Show password'}>
                                <Fa icon={reveal ? 'eye-slash' : 'eye'} />
                            </button>
                        )}
                        <button type={'button'} className={'nx-db-copy' + (copied === tab ? ' is-done' : '')} onClick={() => copy(tab, real)}>
                            <Fa icon={copied === tab ? 'check' : 'copy'} /> {copied === tab ? 'Copied' : 'Copy'}
                        </button>
                    </div>
                </div>
                <pre>{reveal ? real : masked}</pre>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ database card */

function DatabaseRow({
    db,
    serverId,
    fivem,
    perms,
    formats,
    pma,
    open,
    onToggle,
    onRotate,
    onDelete,
}: {
    db: Db;
    serverId: string;
    /** FiveM / RedM server that may write server.cfg: show "Connect to FiveM". */
    fivem: boolean;
    perms: { password: boolean; update: boolean; remove: boolean };
    formats: string[];
    pma: string;
    open: boolean;
    onToggle: () => void;
    onRotate: () => void;
    onDelete: () => void;
}) {
    const pmaUrl = pma
        ? pma
              .replace('{host}', encodeURIComponent(db.realHost))
              .replace('{port}', String(db.port))
              .replace('{database}', encodeURIComponent(db.name))
              .replace('{username}', encodeURIComponent(db.username))
        : '';

    return (
        <>
            <div className={'esp-tr esp-db is-link' + (open ? ' is-open' : '')} role={'button'} tabIndex={0} onClick={onToggle} onKeyDown={(e) => e.key === 'Enter' && onToggle()}>
                <div className={'esp-cell-main'}>
                    <strong title={db.name}>
                        <Fa icon={'chevron-right'} className={'esp-db-chev'} /> {db.short}
                    </strong>
                    <small className={'esp-mono'}>{db.name}</small>
                </div>
                <span className={'esp-mono esp-muted esp-ellipsis'}>
                    {db.host}:{db.port}
                </span>
                <span className={'esp-mono esp-muted esp-ellipsis'}>{db.username}</span>
                <Kebab
                    items={[
                        { label: open ? 'Hide details' : 'Show details', icon: 'eye', onClick: onToggle },
                        { label: 'phpMyAdmin', icon: 'arrow-up-right-from-square', hidden: !pmaUrl, onClick: () => window.open(pmaUrl, '_blank', 'noopener') },
                        { label: 'New password', icon: 'rotate', hidden: !perms.update, onClick: onRotate },
                        { label: 'Delete', icon: 'trash-can', danger: true, hidden: !perms.remove, onClick: onDelete },
                    ]}
                />
            </div>
            {open && (
                <div className={'esp-db-detail'}>
                    <div className={'nx-db-grid'}>
                        <Field label={'Host'} value={db.host} copyKey={'host'} />
                        <Field label={'Port'} value={String(db.port)} copyKey={'port'} />
                        <Field label={'Database'} value={db.name} copyKey={'name'} />
                        <Field label={'Username'} value={db.username} copyKey={'user'} />
                        <Field label={'Password'} value={perms.password ? db.password : ''} copyKey={'pass'} secret />
                        <Field label={'Connections from'} value={db.remote === '%' ? 'Anywhere (%)' : db.remote} copyKey={'remote'} mono={db.remote !== '%'} />
                    </div>
                    {fivem && perms.password && db.password && <FivemConnect serverId={serverId} line={FORMATS.fivem.build(db, db.password)} dbName={db.name} />}
                    {perms.password && db.password && <ConnectionStrings db={db} formats={formats} />}
                </div>
            )}
        </>
    );
}

/* ------------------------------------------------------------------ page */

export default function DatabasesPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const config = getNexoraConfig();
    const pages = config.pages;
    const { data: server } = useServerDetails(id);
    const listed = pages?.dbFormats?.length ? pages.dbFormats : ['jdbc', 'url', 'yaml', 'cli', 'php', 'node', 'python'];
    // FiveM / RedM servers: the server.cfg line comes first.
    const formats = server?.fivem_db ? ['fivem', ...listed.filter((f) => f !== 'fivem')] : listed;
    const key = ['nexora', 'databases', id];
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: key,
        queryFn: () => request<{ data: ApiDatabase[] }>('GET', `${api(id)}?include=password`),
        retry: 0,
    });

    const dbs = useMemo(() => (data?.data ?? []).map((d) => toDb(d, pages?.dbHost ?? '')), [data, pages?.dbHost]);
    const p = server?.permissions;
    const perms = {
        create: can(p, 'database.create'),
        password: can(p, 'database.view_password'),
        update: can(p, 'database.update'),
        remove: can(p, 'database.delete'),
    };
    const limit = server?.feature_limits?.databases ?? 0;
    const full = limit > 0 && dbs.length >= limit;

    const [creating, setCreating] = useState(false);
    const [name, setName] = useState('');
    const [remote, setRemote] = useState('%');
    const [busy, setBusy] = useState(false);
    const [rotating, setRotating] = useState<Db | null>(null);
    const [deleting, setDeleting] = useState<Db | null>(null);
    const [confirm, setConfirm] = useState('');
    const [openId, setOpenId] = useState<string | null>(null);

    const reload = () => queryClient.invalidateQueries({ queryKey: key });
    const nameOk = /^[\w\-.]{3,48}$/.test(name);
    const remoteOk = /^[0-9a-fA-F.:%/_*-]{1,45}$/.test(remote || '%');

    const create = (e?: FormEvent) => {
        e?.preventDefault();
        if (!nameOk || !remoteOk) return;
        setBusy(true);
        request('POST', `${api(id)}?include=password`, { database: name, remote: remote || '%' })
            .then(() => {
                toast.success(`Database ${name} created.`);
                setCreating(false);
                setName('');
                setRemote('%');
                reload();
            })
            .catch((err) => toast.error(errorText(err)))
            .finally(() => setBusy(false));
    };

    const rotate = (db: Db) => {
        setBusy(true);
        request('POST', `${api(id)}/${encodeURIComponent(db.id)}/rotate-password?include=password`)
            .then(() => {
                toast.success(`New password for ${db.short}. Update it in your configs.`);
                setRotating(null);
                reload();
            })
            .catch((err) => toast.error(errorText(err)))
            .finally(() => setBusy(false));
    };

    const remove = (db: Db) => {
        setBusy(true);
        request('DELETE', `${api(id)}/${encodeURIComponent(db.id)}`)
            .then(() => {
                toast.success(`Database ${db.short} deleted.`);
                setDeleting(null);
                setConfirm('');
                reload();
            })
            .catch((err) => toast.error(errorText(err)))
            .finally(() => setBusy(false));
    };

    return (
        <div className={'nx-page nx-db'}>
            <Card>
                <Bar title={'Databases'} sub={limit > 0 ? `${dbs.length} of ${limit} databases used. Click a database for its details and connection strings.` : 'This server cannot have databases (limit 0).'}>
                    {perms.create && limit > 0 && (
                        <Btn icon={'plus'} primary onClick={() => setCreating(true)} disabled={full} title={full ? 'Database limit reached' : undefined}>
                            New database
                        </Btn>
                    )}
                </Bar>
                <div className={'esp-th esp-db'}>
                    <span className={'is-main'}>Name</span>
                    <span>Address</span>
                    <span>Username</span>
                    <span />
                </div>
                {isLoading && <Skeleton rows={2} />}
                {isError && <ErrorRow error={error} retry={() => refetch()} />}
                {data && dbs.length === 0 && (
                    <Empty icon={'database'} title={'No databases yet'} text={limit > 0 ? (server?.fivem_db ? 'Create one for your FiveM resources (ESX, QBCore, oxmysql) and connect it to server.cfg with one click.' : 'Create one for plugins like LuckPerms, CoreProtect or your website.') : 'Ask an administrator to raise the database limit.'} />
                )}
                {dbs.map((db) => (
                    <DatabaseRow
                        key={db.id}
                        db={db}
                        serverId={id}
                        fivem={Boolean(server?.fivem_db) && can(p, 'file.read') && can(p, 'file.update')}
                        perms={perms}
                        formats={formats}
                        pma={pages?.phpmyadmin ?? ''}
                        open={openId === db.id || dbs.length === 1}
                        onToggle={() => setOpenId((o) => (o === db.id ? null : db.id))}
                        onRotate={() => setRotating(db)}
                        onDelete={() => {
                            setConfirm('');
                            setDeleting(db);
                        }}
                    />
                ))}
            </Card>

            {creating && (
                <Modal
                    title={'New database'}
                    onClose={() => setCreating(false)}
                    busy={busy}
                    footer={
                        <>
                            <Btn onClick={() => setCreating(false)} disabled={busy}>
                                Cancel
                            </Btn>
                            <Btn primary busy={busy} disabled={!nameOk || !remoteOk} onClick={() => create()}>
                                Create
                            </Btn>
                        </>
                    }
                >
                    <form onSubmit={create}>
                        <UiField label={'Name'} error={name && !nameOk ? '3–48 characters: letters, numbers, _ - .' : undefined} hint={'The panel adds a short prefix like s1_.'}>
                            <input className={'esp-input'} autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={'luckperms'} maxLength={48} />
                        </UiField>
                        <div className={'esp-presets'}>
                            {(server?.fivem_db ? ['fivem', 'esx', 'qbcore', 'vrp', 'website'] : ['luckperms', 'coreprotect', 'plan', 'litebans', 'website']).map((n) => (
                                <button key={n} type={'button'} onClick={() => setName(n)} className={name === n ? 'is-on' : ''}>
                                    {n}
                                </button>
                            ))}
                        </div>
                        <UiField label={'Connections from'} error={!remoteOk ? 'Not a valid IP or pattern.' : undefined} hint={'Keep % for anywhere, or enter one IP for more security.'}>
                            <input className={'esp-input esp-mono'} value={remote} onChange={(e) => setRemote(e.target.value)} placeholder={'%'} maxLength={45} />
                        </UiField>
                        <button type={'submit'} hidden />
                    </form>
                </Modal>
            )}

            {rotating && (
                <Modal
                    title={`New password for ${rotating.short}?`}
                    text={'The old password stops working right away. Plugins using this database must get the new password, then be reloaded.'}
                    onClose={() => setRotating(null)}
                    busy={busy}
                    footer={
                        <>
                            <Btn onClick={() => setRotating(null)} disabled={busy}>
                                Cancel
                            </Btn>
                            <Btn primary busy={busy} onClick={() => rotate(rotating)}>
                                New password
                            </Btn>
                        </>
                    }
                />
            )}

            {deleting && (
                <Modal
                    title={`Delete ${deleting.short}?`}
                    text={'The database and all its tables are deleted forever. Type the name to confirm.'}
                    onClose={() => setDeleting(null)}
                    busy={busy}
                    footer={
                        <>
                            <Btn onClick={() => setDeleting(null)} disabled={busy}>
                                Cancel
                            </Btn>
                            <Btn danger className={'is-solid'} busy={busy} disabled={confirm !== deleting.short && confirm !== deleting.name} onClick={() => remove(deleting)}>
                                Delete
                            </Btn>
                        </>
                    }
                >
                    <UiField label={'Database name'}>
                        <input className={'esp-input esp-mono'} autoFocus value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={deleting.short} />
                    </UiField>
                </Modal>
            )}
        </div>
    );
}
