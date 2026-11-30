/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:47700570cb
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { errorText } from '@/nexora/server/ui';
import { getNodeSftp, saveNodeSftp } from '@/nexora/admin/nodesApi';

/*
 * Admin → Nodes → a node → Settings (/panel/nodes/<id>/settings): the "SFTP Alias" field, placed
 * right below the FQDN field of the panel's own form. It has its own Save button (the panel's form
 * does not know about it). The alias is the address players see for SFTP (Settings → SFTP and the
 * FileZilla / WinSCP buttons); empty = the node's own address.
 */

const FQDN = 'input[name="fqdn" i], input[id="fqdn" i], input[id*="fqdn" i], input[name*="fqdn" i]';

/** The whole field (label + input) of the FQDN: the highest parent that holds only that one input. */
function fqdnField(): HTMLElement | null {
    const input = document.querySelector<HTMLElement>(FQDN);
    if (!input) return null;
    let el: HTMLElement = input;
    while (el.parentElement && el.parentElement !== document.body && el.parentElement.querySelectorAll('input, select, textarea').length <= 1) {
        el = el.parentElement;
    }
    return el;
}

function Editor({ node }: { node: number }) {
    const queryClient = useQueryClient();
    const { data } = useQuery({ queryKey: ['nexora', 'node-sftp', node], queryFn: () => getNodeSftp(node), retry: 0, refetchOnWindowFocus: false });
    const [value, setValue] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (data) setValue(data.alias);
    }, [data]);

    const dirty = !!data && value.trim() !== data.alias;
    const save = () => {
        if (!dirty || busy) return;
        setBusy(true);
        saveNodeSftp(node, value.trim())
            .then((r) => {
                setValue(r.alias);
                queryClient.setQueryData(['nexora', 'node-sftp', node], (old: unknown) => ({ ...(old as object), alias: r.alias }));
                queryClient.invalidateQueries({ queryKey: ['nexora', 'admin-nodes'] });
                toast.success(r.alias ? 'SFTP alias saved.' : 'SFTP alias removed. The node address is used again.');
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusy(false));
    };

    return (
        <div className={'nx-nsa'}>
            <label htmlFor={'nx-sftp-alias'}>
                <Fa icon={'folder-tree'} /> SFTP Alias
            </label>
            <div className={'nx-nsa-row'}>
                <input
                    id={'nx-sftp-alias'}
                    className={'esp-input'}
                    value={value}
                    maxLength={255}
                    placeholder={data?.fqdn ? `${data.fqdn} (default)` : 'sftp.example.com'}
                    autoComplete={'off'}
                    spellCheck={false}
                    onChange={(e) => setValue(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            save();
                        }
                    }}
                />
                <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-create'} disabled={!dirty || busy} onClick={save}>
                    <Fa icon={busy ? 'circle-notch' : 'floppy-disk'} className={busy ? 'fa-spin' : undefined} /> Save
                </button>
            </div>
            <p>The address players see for SFTP (server Settings → SFTP, FileZilla and WinSCP buttons). Leave it empty to use the FQDN above. Point it to this node in your DNS.</p>
        </div>
    );
}

export default function NodeSftpAlias({ node }: { node: number }) {
    const [slot, setSlot] = useState<HTMLElement | null>(null);
    const [fallback, setFallback] = useState(false);

    useEffect(() => {
        const box = document.createElement('div');
        box.className = 'nx-nsa-slot';
        let raf = 0;
        const place = () => {
            const field = fqdnField();
            if (!field) {
                box.remove();
                setSlot(null);
                return;
            }
            if (!box.isConnected || box.previousElementSibling !== field) field.insertAdjacentElement('afterend', box);
            setSlot(box);
            setFallback(false);
        };
        const schedule = () => {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(place);
        };
        place();
        const mo = new MutationObserver(schedule);
        mo.observe(document.body, { childList: true, subtree: true });
        // The panel's form was not found (different panel version): show the field above the page instead.
        const timer = setTimeout(() => {
            if (!fqdnField()) setFallback(true);
        }, 3500);
        return () => {
            mo.disconnect();
            cancelAnimationFrame(raf);
            clearTimeout(timer);
            box.remove();
        };
    }, [node]);

    if (slot) return createPortal(<Editor node={node} />, slot);
    if (fallback) {
        return (
            <section className={'nx-nsa-card'} aria-label={'SFTP Alias'}>
                <Editor node={node} />
            </section>
        );
    }
    return null;
}
