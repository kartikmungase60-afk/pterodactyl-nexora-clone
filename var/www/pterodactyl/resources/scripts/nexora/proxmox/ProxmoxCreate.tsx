/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:3b19a44bcb
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { useCopy } from '@/nexora/clipboard';
import { bytes } from '@/nexora/dashboard/format';
import OsLogo from '@/nexora/proxmox/OsLogo';
import { ProxmoxMark } from '@/nexora/proxmox/ProxmoxMark';
import { createVps, getPveNode, getPveOptions, getVps, searchUsers } from '@/nexora/proxmox/api';
import type { CreateVpsBody, PanelUser, PveGuest, Vps, VpsKind } from '@/nexora/proxmox/api';
import { bandwidthText, diskText, memText, pct, randomPassword } from '@/nexora/proxmox/format';

/*
 * Admin → Servers → New server → "Proxmox VPS / Dedicated".
 *
 *   New VM        clone of a cloud-init template: cores, memory, disk, network and login are set by Nexora
 *   Existing      a VM or container that already runs in Proxmox is given to a user as it is
 *   Whole node    bare metal: a Proxmox node becomes the user's dedicated server
 */

type Mode = 'clone' | 'link' | 'node';

const PLANS = [
    { label: 'Starter', cores: 1, memory: 2048, disk: 40 },
    { label: 'Basic', cores: 2, memory: 4096, disk: 80 },
    { label: 'Pro', cores: 4, memory: 8192, disk: 160 },
    { label: 'Business', cores: 8, memory: 16384, disk: 320 },
    { label: 'Dedicated', cores: 16, memory: 65536, disk: 1000 },
];

function Section({ n, title, text, children, aside }: { n: number; title: string; text?: string; children: ReactNode; aside?: ReactNode }) {
    return (
        <section className={'nx-px-card'}>
            <header className={'nx-px-card-head'}>
                <span className={'nx-px-num'}>{n}</span>
                <div>
                    <h2>{title}</h2>
                    {text && <p>{text}</p>}
                </div>
                {aside && <div className={'nx-px-card-aside'}>{aside}</div>}
            </header>
            <div className={'nx-px-card-body'}>{children}</div>
        </section>
    );
}

function Field({ label, hint, children, wide, plain }: { label: string; hint?: ReactNode; children: ReactNode; wide?: boolean; plain?: boolean }) {
    // "plain": a widget with its own buttons (owner picker) must not sit in a <label>, the label would steal its clicks.
    const Tag = plain ? 'div' : 'label';
    return (
        <Tag className={'nx-px-field' + (wide ? ' is-wide' : '')}>
            <span>{label}</span>
            {children}
            {hint && <small>{hint}</small>}
        </Tag>
    );
}

function Bar({ value }: { value: number }) {
    return (
        <span className={'nx-px-bar'}>
            <span style={{ width: `${value}%` }} data-level={value >= 90 ? 'high' : value >= 70 ? 'mid' : 'low'} />
        </span>
    );
}

/** Owner picker: search users by name, email, user name or ID. */
function OwnerPicker({ value, onChange }: { value: PanelUser | null; onChange: (u: PanelUser | null) => void }) {
    const [q, setQ] = useState('');
    const [debounced, setDebounced] = useState('');
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const t = setTimeout(() => setDebounced(q.trim()), 220);
        return () => clearTimeout(t);
    }, [q]);
    useEffect(() => {
        const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, []);
    const { data, isFetching } = useQuery({ queryKey: ['nexora', 'proxmox', 'users', debounced], queryFn: () => searchUsers(debounced), enabled: open, staleTime: 30_000 });

    if (value) {
        return (
            <div className={'nx-px-owner is-picked'}>
                <span className={'nx-px-avatar'}>{(value.name || value.username).slice(0, 1).toUpperCase()}</span>
                <span className={'nx-px-owner-text'}>
                    <strong>{value.name || value.username}</strong>
                    <small>
                        {value.email} · #{value.id}
                    </small>
                </span>
                <button type={'button'} className={'esp-btn'} onClick={() => onChange(null)}>
                    <Fa icon={'arrows-rotate'} />
                    <span>Change</span>
                </button>
            </div>
        );
    }

    return (
        <div className={'nx-px-owner'} ref={box}>
            <label className={'nx-px-search'}>
                <Fa icon={isFetching ? 'circle-notch' : 'magnifying-glass'} className={isFetching ? 'fa-spin' : undefined} />
                <input value={q} placeholder={'Search by name, email, username or ID'} onFocus={() => setOpen(true)} onChange={(e) => (setQ(e.target.value), setOpen(true))} />
            </label>
            {open && (
                <div className={'nx-px-pop'} role={'listbox'}>
                    {(data ?? []).map((u) => (
                        <button key={u.id} type={'button'} role={'option'} aria-selected={false} onClick={() => (onChange(u), setOpen(false))}>
                            <span className={'nx-px-avatar'}>{(u.name || u.username).slice(0, 1).toUpperCase()}</span>
                            <span className={'nx-px-owner-text'}>
                                <strong>
                                    {u.name || u.username} {u.admin && <i className={'nx-px-tag'}>Admin</i>}
                                </strong>
                                <small>
                                    {u.email} · {u.username} · #{u.id}
                                </small>
                            </span>
                        </button>
                    ))}
                    {data && data.length === 0 && <p className={'nx-px-pop-empty'}>No user found.</p>}
                </div>
            )}
        </div>
    );
}

const STEPS: [string, string][] = [
    ['clone', 'Cloning the template'],
    ['configure', 'Applying CPU, memory, network and login'],
    ['resizing', 'Growing the disk'],
    ['start', 'Starting the VM'],
    ['done', 'Ready'],
];

function stepIndex(v: Vps): number {
    if (v.status === 'active') return STEPS.length - 1;
    const s = v.step;
    if (s === 'clone' || s === 'cloning' || s === 'stop' || s === 'stopping' || s === 'destroy' || s === 'destroying') return 0;
    if (s === 'configure') return 1;
    if (s === 'resizing') return 2;
    return 3;
}

/** After "Create": live progress of the setup and the login details. */
function Created({ server: first, password, generated, onAgain }: { server: Vps; password: string | null; generated: boolean; onAgain: () => void }) {
    const navigate = useNavigate();
    const { copied, copy } = useCopy();
    const { data } = useQuery({
        queryKey: ['nexora', 'proxmox', 'vps', first.id],
        queryFn: () => getVps(first.id),
        initialData: first,
        refetchInterval: (q) => (q.state.data?.status === 'provisioning' ? 2500 : false),
    });
    const v = data ?? first;
    const at = stepIndex(v);

    return (
        <div className={'nx-px-done'}>
            <div className={'nx-px-done-head'} data-status={v.status}>
                <OsLogo os={v.os} size={54} />
                <div>
                    <h2>{v.name}</h2>
                    <p>
                        {v.status === 'active' ? 'The server is ready.' : v.status === 'failed' ? 'The setup failed.' : 'The server is being set up in Proxmox…'} {v.owner && <>Owner: <b>{v.owner.name || v.owner.username}</b>.</>}
                    </p>
                </div>
                <span className={'nx-px-pill'} data-status={v.status}>
                    {v.status === 'provisioning' ? `${v.progress}%` : v.status}
                </span>
            </div>
            {v.virt === 'qemu' && v.status !== 'active' && v.status !== 'failed' && (
                <>
                    <div className={'nx-px-progress'}>
                        <span style={{ width: `${v.progress}%` }} />
                    </div>
                    <ol className={'nx-px-steps'}>
                        {STEPS.map(([key, label], i) => (
                            <li key={key} data-state={i < at ? 'done' : i === at ? 'now' : 'todo'}>
                                <Fa icon={i < at ? 'circle-check' : i === at ? 'circle-notch' : 'circle'} className={i === at ? 'fa-spin' : undefined} /> {label}
                            </li>
                        ))}
                    </ol>
                </>
            )}
            {v.status === 'failed' && <pre className={'nx-px-error'}>{v.error}</pre>}
            {password && (
                <div className={'nx-px-cred'}>
                    <div>
                        <span>User</span>
                        <code>{v.username}</code>
                    </div>
                    <div>
                        <span>Password{generated ? ' (generated)' : ''}</span>
                        <button type={'button'} onClick={() => copy('pw', password)}>
                            <code>{password}</code>
                            <Fa icon={copied === 'pw' ? 'check' : 'copy'} />
                        </button>
                    </div>
                    <div>
                        <span>IPv4</span>
                        <code>{v.ip === 'dhcp' || !v.ip ? 'DHCP (shown when the guest agent reports it)' : `${v.ip}/${v.cidr ?? 24}`}</code>
                    </div>
                    <p>
                        <Fa icon={'circle-info'} /> The owner finds these details on the server page under “Access”.
                    </p>
                </div>
            )}
            <div className={'nx-px-done-actions'}>
                <button type={'button'} className={'esp-btn is-primary'} onClick={() => navigate({ to: '/' as never, search: { vps: v.id } as never })}>
                    <Fa icon={'arrow-up-right-from-square'} />
                    <span>Open server</span>
                </button>
                <button type={'button'} className={'esp-btn'} onClick={onAgain}>
                    <Fa icon={'plus'} />
                    <span>Create another</span>
                </button>
                <button type={'button'} className={'esp-btn'} onClick={() => navigate({ to: '/panel/servers' as never })}>
                    <Fa icon={'list'} />
                    <span>All servers</span>
                </button>
            </div>
        </div>
    );
}

export default function ProxmoxCreate() {
    const queryClient = useQueryClient();
    const options = useQuery({ queryKey: ['nexora', 'proxmox', 'options'], queryFn: getPveOptions, staleTime: 20_000, retry: 0 });

    const [kind, setKind] = useState<VpsKind>('vps');
    const [mode, setMode] = useState<Mode>('clone');
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [owner, setOwner] = useState<PanelUser | null>(null);
    const [node, setNode] = useState('');
    const [template, setTemplate] = useState<number | null>(null);
    const [guest, setGuest] = useState<PveGuest | null>(null);
    const [cores, setCores] = useState(2);
    const [memory, setMemory] = useState(4096);
    const [disk, setDisk] = useState(80);
    const [bandwidth, setBandwidth] = useState(0);
    const [hostname, setHostname] = useState('');
    const [username, setUsername] = useState('root');
    const [password, setPassword] = useState(() => randomPassword());
    const [showPw, setShowPw] = useState(false);
    const [sshkeys, setSshkeys] = useState('');
    const [storage, setStorage] = useState('');
    const [bridge, setBridge] = useState('');
    const [ipMode, setIpMode] = useState<'static' | 'dhcp'>('static');
    const [ip, setIp] = useState('');
    const [cidr, setCidr] = useState(24);
    const [gateway, setGateway] = useState('');
    const [ip6, setIp6] = useState('');
    const [vmid, setVmid] = useState('');
    const [start, setStart] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [created, setCreated] = useState<{ server: Vps; password: string | null; generated: boolean } | null>(null);

    // Defaults from the Theme Editor once the options are loaded.
    useEffect(() => {
        const o = options.data;
        if (!o || node) return;
        const preferred = o.nodes.find((n) => n.node === o.defaults.node && n.online) ?? o.nodes.find((n) => n.online) ?? o.nodes[0];
        if (preferred) setNode(preferred.node);
        if (o.defaults.storage) setStorage(o.defaults.storage);
        if (o.defaults.bridge) setBridge(o.defaults.bridge);
    }, [options.data, node]);

    const details = useQuery({ queryKey: ['nexora', 'proxmox', 'node', node], queryFn: () => getPveNode(node), enabled: node !== '', staleTime: 20_000, retry: 0 });
    const templates = useMemo(() => (details.data?.templates ?? []).filter((t) => t.listed !== false), [details.data]);
    const tpl = templates.find((t) => t.vmid === template) ?? null;
    const nodeInfo = options.data?.nodes.find((n) => n.node === node);

    useEffect(() => {
        setTemplate(null);
        setGuest(null);
    }, [node]);
    useEffect(() => {
        if (template === null && templates.length) setTemplate(templates[0].vmid);
    }, [templates, template]);
    useEffect(() => {
        if (kind === 'dedicated' && mode === 'clone') setMode('node');
        if (kind === 'vps' && mode === 'node') setMode('clone');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [kind]);

    const reset = () => {
        setCreated(null);
        setName('');
        setDescription('');
        setOwner(null);
        setHostname('');
        setIp('');
        setVmid('');
        setPassword(randomPassword());
        setError('');
    };

    if (created) return <Created {...created} onAgain={reset} />;

    if (options.isError) {
        return (
            <div className={'nx-px-alert'} data-tone={'bad'}>
                <Fa icon={'plug-circle-xmark'} />
                <div>
                    <strong>Proxmox is not reachable</strong>
                    <p>{(options.error as Error).message}</p>
                    <p>
                        Check the address and API token in <a href={'/nexora/editor'}>Theme Editor → Addons → Proxmox</a> and use “Test connection”.
                    </p>
                </div>
                <button type={'button'} className={'esp-btn'} onClick={() => options.refetch()}>
                    <Fa icon={'rotate'} />
                    <span>Try again</span>
                </button>
            </div>
        );
    }

    const missing: string[] = [];
    if (!name.trim()) missing.push('a name');
    if (!owner) missing.push('an owner');
    if (!node) missing.push('a node');
    if (mode === 'clone' && !tpl) missing.push('a template');
    if (mode === 'link' && !guest) missing.push('a VM or container');
    if (mode === 'clone' && ipMode === 'static' && !ip.trim()) missing.push('an IPv4 address (or DHCP)');
    if (mode === 'clone' && password.length < 8) missing.push('a password of 8+ characters');

    const submit = async () => {
        if (missing.length || busy || !owner) return;
        setBusy(true);
        setError('');
        const body: CreateVpsBody = { mode, kind, name: name.trim(), description: description.trim(), owner: owner.id, node };
        if (mode === 'clone') {
            Object.assign(body, {
                template: tpl?.vmid,
                vmid: vmid.trim() ? Number(vmid) : null,
                cores,
                memory,
                disk,
                bandwidth,
                hostname: hostname.trim(),
                username: username.trim() || 'root',
                password,
                sshkeys: sshkeys.trim(),
                storage,
                bridge,
                ip: ipMode === 'dhcp' ? 'dhcp' : ip.trim(),
                cidr,
                gateway: ipMode === 'dhcp' ? '' : gateway.trim(),
                ip6: ip6.trim(),
                start,
            });
        } else if (mode === 'link' && guest) {
            Object.assign(body, { vmid: guest.vmid, virt: guest.virt, bandwidth, ip: ip.trim(), cidr, gateway: gateway.trim() });
        } else {
            Object.assign(body, { bandwidth, ip: ip.trim() });
        }
        try {
            const res = await createVps(body);
            toast.success(`${res.server.name} created`);
            queryClient.invalidateQueries({ queryKey: ['nexora', 'proxmox'] });
            setCreated(res);
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setBusy(false);
        }
    };

    const loadingNodes = options.isLoading;
    const g = (mb: number) => memText(mb);

    return (
        <div className={'nx-px-create'}>
            <div className={'nx-px-main'}>
                <Section n={1} title={'Product'} text={'What the customer gets. A dedicated server can be a whole node or a big VM.'}>
                    <div className={'nx-px-seg is-big'} role={'radiogroup'}>
                        {(
                            [
                                ['vps', 'cloud', 'VPS', 'Virtual server with a share of a node'],
                                ['dedicated', 'server', 'Dedicated', 'Whole machine for one customer'],
                            ] as const
                        ).map(([id, icon, title, text]) => (
                            <button key={id} type={'button'} role={'radio'} aria-checked={kind === id} className={kind === id ? 'is-active' : ''} onClick={() => setKind(id)}>
                                <Fa icon={icon} />
                                <span>
                                    <strong>{title}</strong>
                                    <small>{text}</small>
                                </span>
                            </button>
                        ))}
                    </div>
                    <div className={'nx-px-modes'}>
                        {(
                            [
                                ['clone', 'wand-magic-sparkles', 'New VM from template', 'Nexora clones a cloud-init template and sets CPU, RAM, disk, IP and login.'],
                                ['link', 'link', 'Existing VM / container', 'A guest that already runs in Proxmox is given to the user as it is.'],
                                ['node', 'microchip', 'Whole node (bare metal)', 'The user gets a complete Proxmox node: stats, reboot and shutdown.'],
                            ] as const
                        )
                            .filter(([id]) => (kind === 'vps' ? id !== 'node' : true))
                            .map(([id, icon, title, text]) => (
                                <button key={id} type={'button'} className={'nx-px-mode' + (mode === id ? ' is-active' : '')} onClick={() => setMode(id)}>
                                    <Fa icon={icon} />
                                    <strong>{title}</strong>
                                    <small>{text}</small>
                                </button>
                            ))}
                    </div>
                </Section>

                <Section n={2} title={'Details'} text={'Shown to the customer on the dashboard and the server page.'}>
                    <div className={'nx-px-grid'}>
                        <Field label={'Server name'}>
                            <input className={'esp-input'} value={name} maxLength={80} placeholder={kind === 'vps' ? 'e.g. Web VPS' : 'e.g. Dedicated EPYC'} onChange={(e) => setName(e.target.value)} />
                        </Field>
                        <Field label={'Owner'} plain>
                            <OwnerPicker value={owner} onChange={setOwner} />
                        </Field>
                        <Field label={'Description'} hint={'Optional.'} wide>
                            <input className={'esp-input'} value={description} maxLength={255} placeholder={'e.g. Plan VPS-4, ordered 21.10.2026'} onChange={(e) => setDescription(e.target.value)} />
                        </Field>
                    </div>
                </Section>

                <Section
                    n={3}
                    title={'Node'}
                    text={mode === 'node' ? 'The node that becomes the dedicated server.' : 'Where the machine runs.'}
                    aside={options.data?.web ? <a className={'nx-px-link'} href={options.data.web} target={'_blank'} rel={'noreferrer'}><Fa icon={'arrow-up-right-from-square'} /> Proxmox</a> : null}
                >
                    <div className={'nx-px-nodes'}>
                        {loadingNodes && [0, 1].map((i) => <div key={i} className={'nx-px-node is-skeleton'}><span className={'nx-skel'} /></div>)}
                        {options.data?.nodes.map((n) => (
                            <button key={n.node} type={'button'} disabled={!n.online} className={'nx-px-node' + (node === n.node ? ' is-active' : '')} onClick={() => setNode(n.node)}>
                                <span className={'nx-px-node-head'}>
                                    <span className={'nx-px-dot'} data-on={n.online ? '' : undefined} />
                                    <strong>{n.node}</strong>
                                    <small>{n.online ? `${n.cores} cores` : 'offline'}</small>
                                </span>
                                <span className={'nx-px-node-row'}>
                                    <span>CPU</span>
                                    <Bar value={n.cpu} />
                                    <b>{n.cpu.toFixed(0)}%</b>
                                </span>
                                <span className={'nx-px-node-row'}>
                                    <span>RAM</span>
                                    <Bar value={pct(n.memory, n.memoryMax)} />
                                    <b>{bytes(n.memoryMax - n.memory)} free</b>
                                </span>
                                <span className={'nx-px-node-row'}>
                                    <span>Disk</span>
                                    <Bar value={pct(n.disk, n.diskMax)} />
                                    <b>{bytes(n.diskMax - n.disk)} free</b>
                                </span>
                            </button>
                        ))}
                    </div>
                    {mode === 'node' && details.data?.nodeUsed && (
                        <p className={'nx-px-warn'}>
                            <Fa icon={'triangle-exclamation'} /> This node is already given to a user as a dedicated server.
                        </p>
                    )}
                </Section>

                {mode === 'clone' && (
                    <Section n={4} title={'Operating system'} text={'Cloud-init templates of this node. Name them after the OS (ubuntu-24.04, debian-12…) for the right logo.'}>
                        {details.isLoading && <p className={'nx-px-muted'}><Fa icon={'circle-notch'} className={'fa-spin'} /> Loading templates…</p>}
                        {details.isError && <p className={'nx-px-warn'}>{(details.error as Error).message}</p>}
                        {details.data && templates.length === 0 && (
                            <p className={'nx-px-warn'}>
                                <Fa icon={'triangle-exclamation'} /> No template on {node}. Create a cloud-init VM and “Convert to template” in Proxmox.
                            </p>
                        )}
                        <div className={'nx-px-os-grid'}>
                            {templates.map((t) => (
                                <button key={t.vmid} type={'button'} className={'nx-px-os' + (template === t.vmid ? ' is-active' : '')} onClick={() => setTemplate(t.vmid)}>
                                    <OsLogo os={t.os} size={36} />
                                    <span>
                                        <strong>{t.label || t.name}</strong>
                                        <small>
                                            #{t.vmid} · {t.name}
                                        </small>
                                    </span>
                                    {template === t.vmid && <Fa icon={'circle-check'} className={'nx-px-os-check'} />}
                                </button>
                            ))}
                        </div>
                    </Section>
                )}

                {mode === 'link' && (
                    <Section n={4} title={'Virtual machine or container'} text={'Guests on this node. Already linked ones are greyed out.'}>
                        {details.isLoading && <p className={'nx-px-muted'}><Fa icon={'circle-notch'} className={'fa-spin'} /> Loading guests…</p>}
                        <div className={'nx-px-guests'}>
                            {(details.data?.guests ?? []).map((gst) => (
                                <button
                                    key={`${gst.virt}-${gst.vmid}`}
                                    type={'button'}
                                    disabled={gst.used}
                                    className={'nx-px-guest' + (guest?.vmid === gst.vmid && guest.virt === gst.virt ? ' is-active' : '')}
                                    onClick={() => setGuest(gst)}
                                >
                                    <OsLogo os={gst.os} size={30} />
                                    <span className={'nx-px-guest-name'}>
                                        <strong>{gst.name || `VM ${gst.vmid}`}</strong>
                                        <small>
                                            {gst.virt === 'lxc' ? 'Container' : 'VM'} #{gst.vmid}
                                            {gst.used ? ' · already linked' : ''}
                                        </small>
                                    </span>
                                    <span className={'nx-px-guest-spec'}>
                                        {gst.cores} vCPU · {bytes(gst.memory)} · {bytes(gst.disk)}
                                    </span>
                                    <span className={'nx-px-pill'} data-status={gst.status === 'running' ? 'active' : 'stopped'}>
                                        {gst.status}
                                    </span>
                                </button>
                            ))}
                            {details.data && details.data.guests.length === 0 && <p className={'nx-px-muted'}>No VM or container on {node}.</p>}
                        </div>
                    </Section>
                )}

                {mode === 'clone' && (
                    <Section n={5} title={'Resources'} text={'Pick a plan or set the values yourself.'}>
                        <div className={'nx-px-plans'}>
                            {PLANS.map((p) => (
                                <button
                                    key={p.label}
                                    type={'button'}
                                    className={'nx-px-plan' + (p.cores === cores && p.memory === memory && p.disk === disk ? ' is-active' : '')}
                                    onClick={() => (setCores(p.cores), setMemory(p.memory), setDisk(p.disk))}
                                >
                                    <strong>{p.label}</strong>
                                    <small>
                                        {p.cores} vCPU · {g(p.memory)} · {diskText(p.disk)}
                                    </small>
                                </button>
                            ))}
                        </div>
                        <div className={'nx-px-grid is-4'}>
                            <Field label={'vCPU cores'} hint={nodeInfo ? `Node has ${nodeInfo.cores}` : undefined}>
                                <input className={'esp-input'} type={'number'} min={1} max={512} value={cores} onChange={(e) => setCores(Math.max(1, Number(e.target.value) || 1))} />
                            </Field>
                            <Field label={'Memory (MB)'} hint={memText(memory)}>
                                <input className={'esp-input'} type={'number'} min={128} step={512} value={memory} onChange={(e) => setMemory(Math.max(128, Number(e.target.value) || 128))} />
                            </Field>
                            <Field label={'Disk (GB)'} hint={'Grown from the template size'}>
                                <input className={'esp-input'} type={'number'} min={1} value={disk} onChange={(e) => setDisk(Math.max(1, Number(e.target.value) || 1))} />
                            </Field>
                            <Field label={'Bandwidth (GB / month)'} hint={bandwidthText(bandwidth)}>
                                <input className={'esp-input'} type={'number'} min={0} value={bandwidth} onChange={(e) => setBandwidth(Math.max(0, Number(e.target.value) || 0))} />
                            </Field>
                        </div>
                    </Section>
                )}

                {mode !== 'node' && (
                    <Section n={mode === 'clone' ? 6 : 5} title={'Network'} text={mode === 'clone' ? 'Set through cloud-init on the first network card.' : 'The address the customer connects to (shown on the server page).'}>
                        {mode === 'clone' && (
                            <div className={'nx-px-seg'}>
                                <button type={'button'} className={ipMode === 'static' ? 'is-active' : ''} onClick={() => setIpMode('static')}>
                                    <Fa icon={'thumbtack'} /> Static IPv4
                                </button>
                                <button type={'button'} className={ipMode === 'dhcp' ? 'is-active' : ''} onClick={() => setIpMode('dhcp')}>
                                    <Fa icon={'shuffle'} /> DHCP
                                </button>
                            </div>
                        )}
                        <div className={'nx-px-grid is-4'}>
                            {(ipMode === 'static' || mode !== 'clone') && (
                                <>
                                    <Field label={'IPv4 address'}>
                                        <input className={'esp-input'} value={ip} placeholder={'203.0.113.25'} onChange={(e) => setIp(e.target.value)} />
                                    </Field>
                                    <Field label={'Prefix (CIDR)'} hint={`/${cidr}`}>
                                        <input className={'esp-input'} type={'number'} min={1} max={32} value={cidr} onChange={(e) => setCidr(Math.max(1, Math.min(32, Number(e.target.value) || 24)))} />
                                    </Field>
                                    <Field label={'Gateway'}>
                                        <input className={'esp-input'} value={gateway} placeholder={'203.0.113.1'} onChange={(e) => setGateway(e.target.value)} />
                                    </Field>
                                </>
                            )}
                            {mode === 'clone' && (
                                <Field label={'IPv6 (optional)'} hint={'auto, dhcp or 2001:db8::10/64 via 2001:db8::1'}>
                                    <input className={'esp-input'} value={ip6} placeholder={'auto'} onChange={(e) => setIp6(e.target.value)} />
                                </Field>
                            )}
                        </div>
                        {mode === 'clone' && (
                            <div className={'nx-px-grid'}>
                                <Field label={'Bridge'}>
                                    <select className={'esp-input'} value={bridge} onChange={(e) => setBridge(e.target.value)}>
                                        <option value={''}>Keep the template's bridge</option>
                                        {(details.data?.bridges ?? []).map((b) => (
                                            <option key={b.id} value={b.id}>
                                                {b.id}
                                                {b.cidr ? ` · ${b.cidr}` : ''}
                                                {b.comment ? ` · ${b.comment}` : ''}
                                            </option>
                                        ))}
                                        {bridge && !(details.data?.bridges ?? []).some((b) => b.id === bridge) && <option value={bridge}>{bridge}</option>}
                                    </select>
                                </Field>
                                <Field label={'Disk storage'}>
                                    <select className={'esp-input'} value={storage} onChange={(e) => setStorage(e.target.value)}>
                                        <option value={''}>Same as the template</option>
                                        {(details.data?.storages ?? [])
                                            .filter((s) => s.vm)
                                            .map((s) => (
                                                <option key={s.id} value={s.id}>
                                                    {s.id} ({s.type}) · {bytes(Math.max(0, s.total - s.used))} free
                                                </option>
                                            ))}
                                        {storage && !(details.data?.storages ?? []).some((s) => s.id === storage) && <option value={storage}>{storage}</option>}
                                    </select>
                                </Field>
                            </div>
                        )}
                    </Section>
                )}

                {mode === 'clone' && (
                    <Section n={7} title={'Access'} text={'Login of the customer, set through cloud-init. The owner can look it up and change it later.'}>
                        <div className={'nx-px-grid is-3'}>
                            <Field label={'Host name'} hint={'Empty: made from the server name'}>
                                <input className={'esp-input'} value={hostname} placeholder={name ? name.toLowerCase().replace(/[^a-z0-9.-]+/g, '-') : 'vps1.example.com'} onChange={(e) => setHostname(e.target.value)} />
                            </Field>
                            <Field label={'User'}>
                                <input className={'esp-input'} value={username} onChange={(e) => setUsername(e.target.value)} />
                            </Field>
                            <Field label={'Password'} plain>
                                <span className={'nx-px-pw'}>
                                    <input className={'esp-input'} type={showPw ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} />
                                    <button type={'button'} title={showPw ? 'Hide' : 'Show'} onClick={() => setShowPw((v) => !v)}>
                                        <Fa icon={showPw ? 'eye-slash' : 'eye'} />
                                    </button>
                                    <button type={'button'} title={'Generate'} onClick={() => (setPassword(randomPassword()), setShowPw(true))}>
                                        <Fa icon={'dice'} />
                                    </button>
                                </span>
                            </Field>
                        </div>
                        <Field label={'SSH public keys'} hint={'Optional. One per line (ssh-ed25519 AAAA… user@host).'} wide>
                            <textarea className={'esp-input'} rows={3} value={sshkeys} onChange={(e) => setSshkeys(e.target.value)} placeholder={'ssh-ed25519 AAAAC3Nza... admin@laptop'} />
                        </Field>
                    </Section>
                )}

                {mode === 'clone' && (
                    <Section n={8} title={'Options'}>
                        <div className={'nx-px-grid'}>
                            <Field label={'VMID'} hint={`Empty: the next free ID${options.data ? ` (${options.data.nextId})` : ''}`}>
                                <input className={'esp-input'} inputMode={'numeric'} value={vmid} placeholder={options.data ? String(options.data.nextId) : ''} onChange={(e) => setVmid(e.target.value.replace(/\D/g, ''))} />
                            </Field>
                            <label className={'nx-px-check'}>
                                <input type={'checkbox'} checked={start} onChange={(e) => setStart(e.target.checked)} />
                                <span>
                                    <strong>Start when ready</strong>
                                    <small>Boot the VM right after it is set up.</small>
                                </span>
                            </label>
                        </div>
                    </Section>
                )}
            </div>

            <aside className={'nx-px-summary'}>
                <div className={'nx-px-sum-card'}>
                    <div className={'nx-px-sum-head'}>
                        {mode === 'clone' && tpl ? <OsLogo os={tpl.os} size={46} /> : mode === 'link' && guest ? <OsLogo os={guest.os} size={46} /> : <span className={'nx-px-sum-mark'}><ProxmoxMark size={26} /></span>}
                        <div>
                            <strong>{name.trim() || 'New server'}</strong>
                            <small>
                                {kind === 'vps' ? 'VPS' : 'Dedicated'} · {mode === 'clone' ? 'new VM' : mode === 'link' ? 'existing guest' : 'whole node'}
                            </small>
                        </div>
                    </div>
                    <dl className={'nx-px-sum'}>
                        <div>
                            <dt>Owner</dt>
                            <dd>{owner ? owner.name || owner.username : '—'}</dd>
                        </div>
                        <div>
                            <dt>Node</dt>
                            <dd>{node || '—'}</dd>
                        </div>
                        {mode === 'clone' && (
                            <>
                                <div>
                                    <dt>OS</dt>
                                    <dd>{tpl ? tpl.label || tpl.name : '—'}</dd>
                                </div>
                                <div>
                                    <dt>CPU</dt>
                                    <dd>{cores} vCPU</dd>
                                </div>
                                <div>
                                    <dt>Memory</dt>
                                    <dd>{memText(memory)}</dd>
                                </div>
                                <div>
                                    <dt>Disk</dt>
                                    <dd>{diskText(disk)}</dd>
                                </div>
                                <div>
                                    <dt>Network</dt>
                                    <dd>{ipMode === 'dhcp' ? 'DHCP' : ip ? `${ip}/${cidr}` : '—'}</dd>
                                </div>
                            </>
                        )}
                        {mode === 'link' && (
                            <div>
                                <dt>Guest</dt>
                                <dd>{guest ? `${guest.virt === 'lxc' ? 'CT' : 'VM'} ${guest.vmid}` : '—'}</dd>
                            </div>
                        )}
                        <div>
                            <dt>Bandwidth</dt>
                            <dd>{bandwidthText(bandwidth)}</dd>
                        </div>
                    </dl>
                    {error && <p className={'nx-px-err'}>{error}</p>}
                    <button type={'button'} className={'nx-px-create-btn'} disabled={missing.length > 0 || busy} onClick={submit}>
                        <Fa icon={busy ? 'circle-notch' : 'rocket'} className={busy ? 'fa-spin' : undefined} />
                        {busy ? 'Creating…' : 'Create server'}
                    </button>
                    {missing.length > 0 && <p className={'nx-px-missing'}>Still needed: {missing.join(', ')}.</p>}
                </div>
            </aside>
        </div>
    );
}
