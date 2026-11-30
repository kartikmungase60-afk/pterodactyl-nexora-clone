/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:a84586488b
 */
import { useNavigate } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';
import { ProxmoxMark } from '@/nexora/proxmox/ProxmoxMark';

/*
 * Admin → Servers → New server: the category on top. "Game Server" is the panel's own form (Wings),
 * "Proxmox VPS / Dedicated" swaps it for the Nexora Proxmox form (/panel/servers/new?type=proxmox).
 * Only rendered while Theme Editor → Addons → Proxmox is on.
 */
export default function ServerTypeSwitch({ active }: { active: 'game' | 'proxmox' }) {
    const navigate = useNavigate();
    const go = (type: 'game' | 'proxmox') => {
        if (type === active) return;
        navigate({ to: '/panel/servers/new' as never, search: (type === 'proxmox' ? { type: 'proxmox' } : {}) as never });
    };

    const tiles = [
        {
            id: 'game' as const,
            icon: <Fa icon={'gamepad'} />,
            title: 'Game Server',
            text: 'Minecraft, Rust, FiveM and every other egg. Runs in Docker on a Wings node.',
            tags: ['Wings', 'Eggs', 'Allocations'],
        },
        {
            id: 'proxmox' as const,
            icon: <ProxmoxMark />,
            title: 'Proxmox VPS / Dedicated',
            text: 'A KVM virtual machine from a cloud-init template, an existing VM or container, or a whole node.',
            tags: ['KVM', 'Cloud-init', 'Root access'],
        },
    ];

    return (
        <section className={'nx-px-switch'} aria-label={'Server category'}>
            <div className={'nx-px-switch-head'}>
                <h1>Create Server</h1>
                <p>Choose what you want to create. The rest of the page changes with it.</p>
            </div>
            <div className={'nx-px-switch-tiles'} role={'radiogroup'}>
                {tiles.map((t) => (
                    <button
                        key={t.id}
                        type={'button'}
                        role={'radio'}
                        aria-checked={active === t.id}
                        className={'nx-px-type' + (active === t.id ? ' is-active' : '')}
                        data-type={t.id}
                        onClick={() => go(t.id)}
                    >
                        <span className={'nx-px-type-icon'}>{t.icon}</span>
                        <span className={'nx-px-type-body'}>
                            <strong>{t.title}</strong>
                            <span>{t.text}</span>
                            <span className={'nx-px-type-tags'}>
                                {t.tags.map((tag) => (
                                    <i key={tag}>{tag}</i>
                                ))}
                            </span>
                        </span>
                        <span className={'nx-px-type-check'}>
                            <Fa icon={active === t.id ? 'circle-check' : 'circle'} />
                        </span>
                    </button>
                ))}
            </div>
        </section>
    );
}
