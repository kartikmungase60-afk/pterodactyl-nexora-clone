/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ff76697752
 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { Kebab, Modal } from '@/nexora/server/ui';
import { askConfirm } from '@/nexora/dialog';
import OsLogo from '@/nexora/proxmox/OsLogo';
import { ProxmoxMark } from '@/nexora/proxmox/ProxmoxMark';
import { adminVpsAction, getAdminVps } from '@/nexora/proxmox/api';
import type { Vps } from '@/nexora/proxmox/api';
import { diskText, memText } from '@/nexora/proxmox/format';

/*
 * Admin → Servers: the Proxmox machines above the panel's own (game) server list.
 * Only rendered while Theme Editor → Addons → Proxmox is on.
 */

const KEY = ['nexora', 'proxmox', 'admin'] as const;

export const statusText: Record<string, string> = { provisioning: 'Setting up', active: 'Active', suspended: 'Suspended', failed: 'Failed' };

function DeleteDialog({ v, onClose }: { v: Vps; onClose: () => void }) {
    const queryClient = useQueryClient();
    const [destroy, setDestroy] = useState(v.virt !== 'node');
    const [busy, setBusy] = useState(false);
    const run = async () => {
        if (v.adminId === null) return;
        setBusy(true);
        try {
            await adminVpsAction(v.adminId, 'delete', destroy);
            toast.success(`${v.name} deleted`);
            queryClient.invalidateQueries({ queryKey: ['nexora', 'proxmox'] });
            onClose();
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setBusy(false);
        }
    };
    return (
        <Modal
            title={`Delete ${v.name}?`}
            text={'The server is removed from the panel and from its owner.'}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <button type={'button'} className={'esp-btn'} onClick={onClose} disabled={busy}>
                        <span>Cancel</span>
                    </button>
                    <button type={'button'} className={'esp-btn is-danger'} onClick={run} disabled={busy}>
                        <Fa icon={busy ? 'circle-notch' : 'trash-can'} className={busy ? 'fa-spin' : undefined} />
                        <span>Delete</span>
                    </button>
                </>
            }
        >
            {v.virt !== 'node' ? (
                <label className={'nx-px-check is-danger'}>
                    <input type={'checkbox'} checked={destroy} onChange={(e) => setDestroy(e.target.checked)} />
                    <span>
                        <strong>Also destroy {v.virt === 'lxc' ? 'container' : 'VM'} {v.vmid} in Proxmox</strong>
                        <small>Stops it and deletes it with all its disks. This can not be undone. Unchecked: only the link in the panel is removed.</small>
                    </span>
                </label>
            ) : (
                <p className={'nx-px-muted'}>The node itself is not touched.</p>
            )}
        </Modal>
    );
}

export default function AdminVpsList() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { data, isError, error, refetch } = useQuery({
        queryKey: KEY,
        queryFn: getAdminVps,
        staleTime: 10_000,
        retry: 0,
        refetchInterval: (q) => (q.state.data?.servers.some((s) => s.status === 'provisioning') ? 4000 : false),
    });
    const [deleting, setDeleting] = useState<Vps | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [open, setOpen] = useState(true);

    const act = async (v: Vps, action: 'suspend' | 'unsuspend' | 'retry') => {
        if (v.adminId === null) return;
        if (action === 'suspend' && !(await askConfirm({ title: `Suspend ${v.name}?`, text: 'The machine is stopped and the owner can not start it until it is unsuspended.', tone: 'warn', confirm: 'Suspend' }))) return;
        setBusy(v.id);
        try {
            await adminVpsAction(v.adminId, action);
            toast.success(action === 'retry' ? 'Setup restarted' : action === 'suspend' ? 'Suspended' : 'Unsuspended');
            queryClient.invalidateQueries({ queryKey: ['nexora', 'proxmox'] });
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setBusy(null);
        }
    };

    const servers = data?.servers ?? [];

    return (
        <section className={'nx-px-admin'} aria-label={'Proxmox servers'}>
            <header className={'nx-px-admin-head'}>
                <button type={'button'} className={'nx-px-admin-title'} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
                    <span className={'nx-px-sum-mark'}>
                        <ProxmoxMark size={20} />
                    </span>
                    <span>
                        <strong>Proxmox VPS & Dedicated</strong>
                        <small>{data ? `${servers.length} server${servers.length === 1 ? '' : 's'}` : 'Loading…'}</small>
                    </span>
                    <Fa icon={open ? 'chevron-up' : 'chevron-down'} />
                </button>
                <div className={'nx-px-admin-actions'}>
                    {data?.web && (
                        <a className={'esp-btn'} href={data.web} target={'_blank'} rel={'noreferrer'}>
                            <Fa icon={'arrow-up-right-from-square'} />
                            <span>Proxmox</span>
                        </a>
                    )}
                    <button type={'button'} className={'esp-btn is-primary'} onClick={() => navigate({ to: '/panel/servers/new' as never, search: { type: 'proxmox' } as never })}>
                        <Fa icon={'plus'} />
                        <span>New Proxmox server</span>
                    </button>
                </div>
            </header>

            {open && (
                <div className={'nx-px-table'}>
                    {isError && (
                        <div className={'nx-px-alert'} data-tone={'bad'}>
                            <Fa icon={'plug-circle-xmark'} />
                            <div>
                                <strong>Could not load the Proxmox servers</strong>
                                <p>{(error as Error).message}</p>
                            </div>
                            <button type={'button'} className={'esp-btn'} onClick={() => refetch()}>
                                <Fa icon={'rotate'} />
                                <span>Try again</span>
                            </button>
                        </div>
                    )}
                    {data && servers.length === 0 && (
                        <p className={'nx-px-empty'}>
                            <Fa icon={'server'} /> No Proxmox server yet. Use “New Proxmox server” to create the first VPS or dedicated server.
                        </p>
                    )}
                    {servers.map((v) => (
                        <div key={v.id} className={'nx-px-row'} data-status={v.status}>
                            <OsLogo os={v.os} size={34} />
                            <a
                                className={'nx-px-row-name'}
                                href={`/?vps=${v.id}`}
                                onClick={(e) => {
                                    if (e.button !== 0 || e.metaKey || e.ctrlKey) return;
                                    e.preventDefault();
                                    navigate({ to: '/' as never, search: { vps: v.id } as never });
                                }}
                            >
                                <strong>{v.name}</strong>
                                <small>
                                    {v.kind === 'dedicated' ? 'Dedicated' : 'VPS'} · {v.osLabel || v.os}
                                    {v.hostname ? ` · ${v.hostname}` : ''}
                                </small>
                            </a>
                            <span className={'nx-px-row-owner'}>
                                <Fa icon={'user'} /> {v.owner ? v.owner.name || v.owner.username : '—'}
                            </span>
                            <span className={'nx-px-row-where'}>
                                <code>{v.node}</code>
                                {v.vmid !== null && <code>{v.virt === 'lxc' ? 'CT' : 'VM'} {v.vmid}</code>}
                            </span>
                            <span className={'nx-px-row-spec'}>
                                {v.cores} vCPU · {memText(v.memory)} · {diskText(v.disk)}
                            </span>
                            <span className={'nx-px-row-ip'}>{v.ip && v.ip !== 'dhcp' ? v.ip : v.ip === 'dhcp' ? 'DHCP' : '—'}</span>
                            <span className={'nx-px-pill'} data-status={v.status} title={v.error || undefined}>
                                {busy === v.id ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : v.status === 'provisioning' ? `${v.progress}%` : statusText[v.status] ?? v.status}
                            </span>
                            <Kebab
                                items={[
                                    { label: 'Open', icon: 'arrow-up-right-from-square', onClick: () => navigate({ to: '/' as never, search: { vps: v.id } as never }) },
                                    { label: 'Retry setup', icon: 'rotate-right', hidden: v.status !== 'failed', onClick: () => act(v, 'retry') },
                                    { label: 'Suspend', icon: 'pause', hidden: v.status !== 'active', onClick: () => act(v, 'suspend') },
                                    { label: 'Unsuspend', icon: 'play', hidden: v.status !== 'suspended', onClick: () => act(v, 'unsuspend') },
                                    { label: 'Delete', icon: 'trash-can', danger: true, onClick: () => setDeleting(v) },
                                ]}
                            />
                        </div>
                    ))}
                </div>
            )}
            {deleting && <DeleteDialog v={deleting} onClose={() => setDeleting(null)} />}
        </section>
    );
}
