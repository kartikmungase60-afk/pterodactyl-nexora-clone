/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:567609a591
 */
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { copyText, useCopy } from '@/nexora/clipboard';
import { request } from '@/nexora/dashboard/api';
import { Bar, Btn, Card, Empty, ErrorRow, Field, Kebab, Modal, Skeleton, errorText, relTime } from '@/nexora/server/ui';

/* Subdomains addon: /server/<id>/subdomains (Cloudflare DNS, see app/Nexora/Subdomains.php). */

interface Sub {
    id: number;
    name: string;
    domain: string;
    host: string;
    address: string;
    srv: boolean;
    target: string;
    port: number;
    created_at: string;
}

interface Data {
    subdomains: Sub[];
    domains: string[];
    limit: number;
    srv: boolean;
    target: { type: string; content: string; port: number; error: string };
    can_create: boolean;
    can_delete: boolean;
}

const api = (id: string, path = '') => `/nexora/api/servers/${encodeURIComponent(id)}/subdomains${path}`;
const NAME = /^[a-z0-9]([a-z0-9-]{0,30}[a-z0-9])?$/;

function AddressCell({ sub }: { sub: Sub }) {
    const { copied, copy } = useCopy();
    return (
        <div className={'esp-cell-main esp-sub-main'}>
            <strong>
                <span className={'esp-sub-ico'}>
                    <Fa icon={'globe'} />
                </span>
                <span className={'esp-ellipsis'} title={sub.address}>
                    {sub.address}
                </span>
                <button type={'button'} className={'nx-db-btn' + (copied === 'a' ? ' is-done' : '')} onClick={() => copy('a', sub.address)} title={'Copy'} aria-label={'Copy address'}>
                    <Fa icon={copied === 'a' ? 'check' : 'copy'} />
                </button>
            </strong>
            <small>{sub.srv ? 'Players join without a port (SRV record)' : `Players join with ${sub.host}:${sub.port}`}</small>
        </div>
    );
}

export default function SubdomainsPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const key = ['nexora', 'subdomains', id];
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: key,
        queryFn: () => request<Data>('GET', api(id)),
        retry: 0,
    });
    const reload = () => {
        queryClient.invalidateQueries({ queryKey: key });
        queryClient.invalidateQueries({ queryKey: ['nexora', 'server', id] });
    };

    const subs = data?.subdomains ?? [];
    const full = data ? subs.length >= data.limit : false;
    const [creating, setCreating] = useState(false);
    const [name, setName] = useState('');
    const [domain, setDomain] = useState('');
    const [busy, setBusy] = useState(false);
    const [check, setCheck] = useState<{ name: string; ok: boolean; reason: string } | null>(null);
    const [deleting, setDeleting] = useState<Sub | null>(null);

    useEffect(() => {
        if (data?.domains.length && !data.domains.includes(domain)) setDomain(data.domains[0]);
    }, [data?.domains]);

    // Live "available?" check while typing.
    const clean = name.trim().toLowerCase();
    useEffect(() => {
        if (!creating || !NAME.test(clean) || !domain) {
            setCheck(null);
            return;
        }
        const t = window.setTimeout(() => {
            request<{ available: boolean; reason: string }>('GET', api(id, `/check?name=${encodeURIComponent(clean)}&domain=${encodeURIComponent(domain)}`))
                .then((r) => setCheck({ name: `${clean}@${domain}`, ok: r.available, reason: r.reason }))
                .catch(() => setCheck(null));
        }, 350);
        return () => window.clearTimeout(t);
    }, [clean, domain, creating]);

    const formatError = clean && !NAME.test(clean) ? 'Lowercase letters, numbers and dashes, not at the start or end.' : undefined;
    const current = check && check.name === `${clean}@${domain}` ? check : null;

    const create = (e?: FormEvent) => {
        e?.preventDefault();
        if (!NAME.test(clean) || !domain || (current && !current.ok)) return;
        setBusy(true);
        request<{ subdomain: Sub }>('POST', api(id), { name: clean, domain })
            .then((r) => {
                toast.success(`${r.subdomain.host} is ready. DNS can take a minute to reach every player.`);
                setCreating(false);
                setName('');
                reload();
            })
            .catch((err) => toast.error(errorText(err)))
            .finally(() => setBusy(false));
    };

    const sync = (sub: Sub) => {
        request<{ subdomain: Sub }>('POST', api(id, `/${sub.id}/sync`))
            .then(() => {
                toast.success(`${sub.host} points to the server's current address.`);
                reload();
            })
            .catch((err) => toast.error(errorText(err)));
    };

    const remove = (sub: Sub) => {
        setBusy(true);
        request('POST', api(id, `/${sub.id}/delete`))
            .then(() => {
                toast.success(`${sub.host} removed.`);
                setDeleting(null);
                reload();
            })
            .catch((err) => toast.error(errorText(err)))
            .finally(() => setBusy(false));
    };

    const targetText = data?.target.type ? `${data.target.type === 'CNAME' ? 'CNAME' : 'IP'} ${data.target.content}` : '';

    return (
        <div className={'nx-page nx-sub'}>
            <Card>
                <Bar
                    title={'Subdomains'}
                    sub={
                        data
                            ? `${subs.length} of ${data.limit} used. Give your server an address that is easy to remember${data.srv ? ', players join without typing a port' : ''}.`
                            : 'An easy address for your server.'
                    }
                >
                    {data?.can_create && (
                        <Btn icon={'plus'} primary onClick={() => setCreating(true)} disabled={full || !data.domains.length || Boolean(data.target.error)} title={full ? 'Limit reached' : undefined}>
                            New subdomain
                        </Btn>
                    )}
                </Bar>
                {data?.target.error && (
                    <div className={'esp-sub-warn'}>
                        <Fa icon={'triangle-exclamation'} /> {data.target.error}
                    </div>
                )}
                <div className={'esp-th esp-sub'}>
                    <span className={'is-main'}>Address</span>
                    <span>Points to</span>
                    <span>Created</span>
                    <span />
                </div>
                {isLoading && <Skeleton rows={2} />}
                {isError && <ErrorRow error={error} retry={() => refetch()} />}
                {data && subs.length === 0 && (
                    <Empty icon={'globe'} title={'No subdomain yet'} text={`Pick a name, e.g. survival.${data.domains[0] ?? 'example.com'}, and share it with your players instead of an IP.`}>
                        {data.can_create && data.domains.length > 0 && !data.target.error && (
                            <Btn icon={'plus'} primary onClick={() => setCreating(true)}>
                                New subdomain
                            </Btn>
                        )}
                    </Empty>
                )}
                {subs.map((sub) => (
                    <div key={sub.id} className={'esp-tr esp-sub'}>
                        <AddressCell sub={sub} />
                        <span className={'esp-mono esp-muted esp-ellipsis'} title={sub.target}>
                            {sub.target.replace(/^A{1,4} /, '')}
                            {sub.srv && <em className={'esp-sub-tag'}>SRV :{sub.port}</em>}
                        </span>
                        <span className={'esp-muted'} title={sub.created_at}>
                            {relTime(sub.created_at)}
                        </span>
                        <Kebab
                            items={[
                                { label: 'Copy address', icon: 'copy', onClick: () => void copyText(sub.address).then(() => toast.success('Copied.')) },
                                { label: 'Update to current IP', icon: 'rotate', hidden: !data?.can_create, onClick: () => sync(sub) },
                                { label: 'Delete', icon: 'trash-can', danger: true, hidden: !data?.can_delete, onClick: () => setDeleting(sub) },
                            ]}
                        />
                    </div>
                ))}
            </Card>

            {creating && data && (
                <Modal
                    title={'New subdomain'}
                    text={targetText ? `It points to this server (${targetText}${data.target.port ? `, port ${data.target.port}` : ''}).` : undefined}
                    onClose={() => setCreating(false)}
                    busy={busy}
                    footer={
                        <>
                            <Btn onClick={() => setCreating(false)} disabled={busy}>
                                Cancel
                            </Btn>
                            <Btn primary busy={busy} disabled={!NAME.test(clean) || !domain || (current !== null && !current.ok)} onClick={() => create()}>
                                Create
                            </Btn>
                        </>
                    }
                >
                    <form onSubmit={create}>
                        <Field
                            label={'Name'}
                            error={formatError ?? (current && !current.ok ? current.reason : undefined)}
                            hint={current?.ok ? 'Available.' : 'Lowercase letters, numbers and dashes.'}
                        >
                            <div className={'esp-sub-input'}>
                                <input
                                    className={'esp-input esp-mono'}
                                    autoFocus
                                    value={name}
                                    onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                                    placeholder={'survival'}
                                    maxLength={32}
                                />
                                {data.domains.length > 1 ? (
                                    <select className={'esp-input esp-mono'} value={domain} onChange={(e) => setDomain(e.target.value)}>
                                        {data.domains.map((d) => (
                                            <option key={d} value={d}>
                                                .{d}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <span className={'esp-sub-suffix esp-mono'}>.{domain}</span>
                                )}
                            </div>
                        </Field>
                        <div className={'esp-sub-preview'}>
                            <Fa icon={current?.ok ? 'circle-check' : 'globe'} />
                            <span className={'esp-mono'}>
                                {clean || 'name'}.{domain}
                                {!data.srv && data.target.port ? `:${data.target.port}` : ''}
                            </span>
                            <small>{data.srv ? 'Minecraft finds the port by itself (SRV record).' : 'Players add the port after the address.'}</small>
                        </div>
                        <button type={'submit'} hidden />
                    </form>
                </Modal>
            )}

            {deleting && (
                <Modal
                    title={`Remove ${deleting.host}?`}
                    text={'The address stops working within a few minutes. Players can still join with the IP.'}
                    onClose={() => setDeleting(null)}
                    busy={busy}
                    footer={
                        <>
                            <Btn onClick={() => setDeleting(null)} disabled={busy}>
                                Cancel
                            </Btn>
                            <Btn danger className={'is-solid'} busy={busy} onClick={() => remove(deleting)}>
                                Remove
                            </Btn>
                        </>
                    }
                />
            )}
        </div>
    );
}
