/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:7c695dcea7
 */
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { Modal, Toggle } from '@/nexora/server/ui';
import { confirmPhrase, getBulkServers, getBulkUsers, phraseMatches, runServerAction, runUserDelete } from '@/nexora/admin/bulkApi';
import type { BulkResult, BulkServer, BulkUser, ServerAction } from '@/nexora/admin/bulkApi';

/*
 * 1.8.22: the windows behind the bulk actions (Admin → Servers / Users, the server admin bar and the server's
 * admin page): suspend with a reason the owner sees, unsuspend, and delete with the name typed as confirmation.
 */

const REASONS = ['Unpaid invoice', 'Violation of the terms of service', 'Abuse or attacks from this server', 'Requested by the owner', 'Under investigation'];

function Results({ results, onClose }: { results: BulkResult[]; onClose: () => void }) {
    const ok = results.filter((r) => r.ok).length;
    return (
        <Modal
            title={ok === results.length ? 'Done' : `${ok} of ${results.length} done`}
            text={ok === results.length ? undefined : 'Some items could not be changed. The reason is next to each one.'}
            onClose={onClose}
            footer={
                <button type={'button'} className={'nx-btn nx-btn-primary'} onClick={onClose}>
                    Close
                </button>
            }
        >
            <ul className={'nx-bulk-results'}>
                {results.map((r) => (
                    <li key={r.id} data-ok={r.ok || undefined}>
                        <Fa icon={r.ok ? 'circle-check' : 'circle-xmark'} />
                        <strong>{r.name}</strong>
                        <span>{r.message}</span>
                    </li>
                ))}
            </ul>
        </Modal>
    );
}

function NameList({ items }: { items: { id: number; name: string; sub?: string; warn?: string }[] }) {
    return (
        <ul className={'nx-bulk-names'}>
            {items.map((i) => (
                <li key={i.id} data-warn={i.warn ? '' : undefined}>
                    <strong>{i.name}</strong>
                    {i.sub && <small>{i.sub}</small>}
                    {i.warn && <em>{i.warn}</em>}
                </li>
            ))}
        </ul>
    );
}

/** Suspend / unsuspend / delete one or more servers. onDone gets called after a successful run. */
export function ServerActionDialog({ action, ids, onClose, onDone }: { action: ServerAction; ids: number[]; onClose: () => void; onDone?: (results: BulkResult[]) => void }) {
    const [servers, setServers] = useState<BulkServer[] | null>(null);
    const [reason, setReason] = useState('');
    const [notify, setNotify] = useState(true);
    const [force, setForce] = useState(false);
    const [typed, setTyped] = useState('');
    const [busy, setBusy] = useState(false);
    const [results, setResults] = useState<BulkResult[] | null>(null);

    useEffect(() => {
        getBulkServers(ids)
            .then((list) => {
                setServers(list);
                if (action === 'suspend' && list.length === 1 && list[0].reason) setReason(list[0].reason);
            })
            .catch((e: Error) => {
                toast.error(e.message);
                onClose();
            });
    }, []);

    if (results) {
        return (
            <Results
                results={results}
                onClose={() => {
                    onClose();
                    onDone?.(results);
                }}
            />
        );
    }

    const count = ids.length;
    const single = count === 1;
    const phrase = confirmPhrase(count, 'servers', servers?.[0]?.name ?? '');
    const ready = servers !== null && (action !== 'delete' || phraseMatches(typed, phrase, single));
    const plural = single ? 'server' : `${count} servers`;
    const title = action === 'suspend' ? `Suspend ${single ? servers?.[0]?.name ?? 'server' : plural}` : action === 'unsuspend' ? `Unsuspend ${single ? servers?.[0]?.name ?? 'server' : plural}` : `Delete ${single ? servers?.[0]?.name ?? 'server' : plural}`;

    const run = () => {
        setBusy(true);
        runServerAction({ action, ids, reason: action === 'suspend' ? reason : undefined, notify, force: action === 'delete' ? force : undefined, confirm: action === 'delete' ? typed : undefined })
            .then((d) => setResults(d.results))
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setBusy(false));
    };

    return (
        <Modal
            title={title}
            text={
                action === 'suspend'
                    ? 'The server is stopped and locked. The owner sees the reason on the server and on the dashboard.'
                    : action === 'unsuspend'
                      ? 'The server can be used again. The reason is removed.'
                      : 'The server, its files and backups on the node are removed for good. This can not be undone.'
            }
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <button type={'button'} className={'nx-btn'} onClick={onClose} disabled={busy}>
                        Cancel
                    </button>
                    <button type={'button'} className={'nx-btn ' + (action === 'delete' ? 'nx-btn-danger' : 'nx-btn-primary')} onClick={run} disabled={!ready || busy}>
                        <Fa icon={busy ? 'circle-notch' : action === 'suspend' ? 'ban' : action === 'unsuspend' ? 'play' : 'trash-can'} className={busy ? 'fa-spin' : undefined} />{' '}
                        {action === 'suspend' ? 'Suspend' : action === 'unsuspend' ? 'Unsuspend' : 'Delete for good'}
                    </button>
                </>
            }
        >
            {!servers ? (
                <p className={'nx-bulk-loading'}>
                    <Fa icon={'circle-notch'} className={'fa-spin'} /> Loading…
                </p>
            ) : (
                <div className={'nx-bulk-form'}>
                    {!single && <NameList items={servers.map((s) => ({ id: s.id, name: s.name, sub: s.owner ? `Owner: ${s.owner}` : undefined, warn: action === 'suspend' && s.suspended ? 'Suspended already: the reason is replaced' : action === 'unsuspend' && !s.suspended ? 'Not suspended' : undefined }))} />}
                    {single && servers[0] && (
                        <div className={'nx-bulk-one'}>
                            <Fa icon={'server'} />
                            <span>
                                <strong>{servers[0].name}</strong>
                                <small>
                                    {servers[0].identifier}
                                    {servers[0].owner ? ` · Owner: ${servers[0].owner}` : ''}
                                </small>
                            </span>
                        </div>
                    )}

                    {action === 'suspend' && (
                        <>
                            <label className={'nx-bulk-field'}>
                                <span>
                                    Reason <em>shown to the owner</em>
                                </span>
                                <textarea rows={3} maxLength={500} value={reason} placeholder={'Why is the server suspended?'} onChange={(e) => setReason(e.target.value)} />
                                <small>{reason.length}/500</small>
                            </label>
                            <div className={'nx-bulk-chips'}>
                                {REASONS.map((r) => (
                                    <button key={r} type={'button'} className={'nx-bulk-chip'} data-on={reason === r || undefined} onClick={() => setReason(r)}>
                                        {r}
                                    </button>
                                ))}
                            </div>
                        </>
                    )}

                    {(action === 'suspend' || action === 'unsuspend') && (
                        <div className={'nx-bulk-switch'}>
                            <span>
                                <strong>Notify the owner</strong>
                                <small>A notification in the panel{action === 'suspend' ? ' with the reason' : ''}.</small>
                            </span>
                            <Toggle on={notify} onChange={setNotify} label={'Notify the owner'} />
                        </div>
                    )}

                    {action === 'delete' && (
                        <>
                            <div className={'nx-bulk-switch'}>
                                <span>
                                    <strong>Force delete</strong>
                                    <small>Also when the node can not be reached. Files may stay on the node.</small>
                                </span>
                                <Toggle on={force} onChange={setForce} label={'Force delete'} />
                            </div>
                            <label className={'nx-bulk-field is-danger'}>
                                <span>
                                    To confirm, type <code>{phrase}</code>
                                </span>
                                <input type={'text'} value={typed} autoComplete={'off'} spellCheck={false} placeholder={phrase} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ready && !busy && run()} />
                            </label>
                        </>
                    )}
                </div>
            )}
        </Modal>
    );
}

/** Delete one or more users (users with servers, administrators and yourself are skipped). */
export function UserDeleteDialog({ ids, onClose, onDone }: { ids: number[]; onClose: () => void; onDone?: (results: BulkResult[]) => void }) {
    const [users, setUsers] = useState<BulkUser[] | null>(null);
    const [typed, setTyped] = useState('');
    const [busy, setBusy] = useState(false);
    const [results, setResults] = useState<BulkResult[] | null>(null);

    useEffect(() => {
        getBulkUsers(ids)
            .then(setUsers)
            .catch((e: Error) => {
                toast.error(e.message);
                onClose();
            });
    }, []);

    if (results) {
        return (
            <Results
                results={results}
                onClose={() => {
                    onClose();
                    onDone?.(results);
                }}
            />
        );
    }

    const count = ids.length;
    const single = count === 1;
    const phrase = confirmPhrase(count, 'users', users?.[0]?.username ?? '');
    const blocked = (users ?? []).filter((u) => u.self || u.admin || u.servers > 0).length;
    const ready = users !== null && blocked < count && phraseMatches(typed, phrase, single);
    const run = () => {
        setBusy(true);
        runUserDelete(ids, typed)
            .then((d) => setResults(d.results))
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setBusy(false));
    };

    return (
        <Modal
            title={single ? `Delete ${users?.[0]?.username ?? 'user'}` : `Delete ${count} users`}
            text={'The accounts are removed for good. Users that still own servers, administrators and your own account are skipped.'}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <button type={'button'} className={'nx-btn'} onClick={onClose} disabled={busy}>
                        Cancel
                    </button>
                    <button type={'button'} className={'nx-btn nx-btn-danger'} onClick={run} disabled={!ready || busy}>
                        <Fa icon={busy ? 'circle-notch' : 'user-xmark'} className={busy ? 'fa-spin' : undefined} /> Delete for good
                    </button>
                </>
            }
        >
            {!users ? (
                <p className={'nx-bulk-loading'}>
                    <Fa icon={'circle-notch'} className={'fa-spin'} /> Loading…
                </p>
            ) : (
                <div className={'nx-bulk-form'}>
                    <NameList
                        items={users.map((u) => ({
                            id: u.id,
                            name: u.username,
                            sub: u.email,
                            warn: u.self ? 'Your own account: skipped' : u.admin ? 'Administrator: skipped' : u.servers > 0 ? `Owns ${u.servers} server${u.servers === 1 ? '' : 's'}: skipped` : undefined,
                        }))}
                    />
                    {blocked >= count ? (
                        <p className={'nx-bulk-note'}>
                            <Fa icon={'circle-info'} /> None of these accounts can be deleted.
                        </p>
                    ) : (
                        <label className={'nx-bulk-field is-danger'}>
                            <span>
                                To confirm, type <code>{phrase}</code>
                            </span>
                            <input type={'text'} value={typed} autoComplete={'off'} spellCheck={false} placeholder={phrase} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ready && !busy && run()} />
                        </label>
                    )}
                </div>
            )}
        </Modal>
    );
}
