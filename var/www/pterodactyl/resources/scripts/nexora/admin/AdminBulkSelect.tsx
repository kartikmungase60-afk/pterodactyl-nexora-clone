/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:af56e17eb1
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Fa from '@/nexora/Fa';
import { ServerActionDialog, UserDeleteDialog } from '@/nexora/admin/BulkDialogs';
import type { ServerAction } from '@/nexora/admin/bulkApi';

/*
 * 1.8.22: Admin → Servers and Admin → Users: a checkbox in front of every row of the panel's own list and a bar
 * at the bottom for the picked ones (servers: suspend with a reason, unsuspend, delete; users: delete).
 * Works on the rows as they appear (pages, search, sorting), like the egg logos of the server list.
 */

type Kind = 'servers' | 'users';

const LINKS: Record<Kind, RegExp> = {
    servers: /^\/panel\/servers\/(\d+)$/,
    users: /^\/panel\/users\/(\d+)$/,
};

const rowOf = (a: HTMLAnchorElement): HTMLElement | null => a.closest('tr') ?? a.closest('li, article, [role="row"]');

export default function AdminBulkSelect({ kind }: { kind: Kind }) {
    const [picked, setPicked] = useState<number[]>([]);
    const [onPage, setOnPage] = useState<number[]>([]);
    const [dialog, setDialog] = useState<ServerAction | 'delete-users' | null>(null);
    const pickedRef = useRef<Set<number>>(new Set());
    const pageRef = useRef<(on: boolean) => void>(() => undefined);
    const onPageRef = useRef<number[]>([]);

    /** The header checkbox: checked = the whole page is picked, dash = part of it. */
    const syncHead = useCallback((ids: number[] = onPageRef.current) => {
        onPageRef.current = ids;
        const all = ids.length > 0 && ids.every((id) => pickedRef.current.has(id));
        const some = !all && ids.some((id) => pickedRef.current.has(id));
        document.querySelectorAll<HTMLInputElement>('input.nx-bulk-box[data-id="all"]').forEach((box) => {
            box.checked = all;
            box.indeterminate = some;
        });
    }, []);

    const toggle = useCallback((id: number, on: boolean) => {
        const next = new Set(pickedRef.current);
        if (on) next.add(id);
        else next.delete(id);
        pickedRef.current = next;
        setPicked([...next]);
        document.querySelector(`input.nx-bulk-box[data-id="${id}"]`)?.closest('.nx-bulk-row')?.toggleAttribute('data-nx-picked', on);
        syncHead();
    }, []);

    const sync = useCallback(() => {
        document.querySelectorAll<HTMLInputElement>('input.nx-bulk-box').forEach((box) => {
            if (box.dataset.id === 'all') return;
            box.checked = pickedRef.current.has(Number(box.dataset.id));
            box.closest('.nx-bulk-row')?.toggleAttribute('data-nx-picked', box.checked);
        });
        syncHead();
    }, []);

    useEffect(() => {
        const LINK = LINKS[kind];
        let frame = 0;
        let dead = false;

        const makeBox = (id: string, label: string, onChange: (on: boolean) => void) => {
            const cell = document.createElement('label');
            cell.className = 'nx-bulk-cell';
            cell.title = label;
            const box = document.createElement('input');
            box.type = 'checkbox';
            box.className = 'nx-bulk-box';
            box.dataset.id = id;
            box.setAttribute('aria-label', label);
            // The panel's rows open the item on click: the checkbox must not.
            cell.addEventListener('click', (e) => e.stopPropagation());
            box.addEventListener('change', () => onChange(box.checked));
            cell.appendChild(box);
            cell.appendChild(document.createElement('i'));
            return cell;
        };

        const scan = () => {
            frame = 0;
            if (dead) return;
            const seen: number[] = [];
            const done = new Set<HTMLElement>();
            const tables = new Set<HTMLTableElement>();
            document.querySelectorAll<HTMLAnchorElement>('.nx-content a[href^="/panel/"]').forEach((a) => {
                const m = (a.getAttribute('href') ?? '').match(LINK);
                if (!m) return;
                const row = rowOf(a);
                if (!row || done.has(row)) return;
                done.add(row);
                const id = Number(m[1]);
                seen.push(id);
                // The checkbox sits in the padding of the first cell (absolutely placed), so the panel's own cell
                // content (a full-width, truncating block) keeps its width and nothing is pushed out of the row.
                const host = (row.tagName === 'TR' ? (row as HTMLTableRowElement).cells[0] : row) as HTMLElement | undefined;
                if (!host) return;
                let box = host.querySelector<HTMLInputElement>(':scope > .nx-bulk-cell input.nx-bulk-box');
                if (!box || box.dataset.id !== String(id)) {
                    host.querySelector(':scope > .nx-bulk-cell')?.remove();
                    host.classList.add('nx-bulk-host');
                    host.insertBefore(makeBox(String(id), 'Select', (on) => toggle(id, on)), host.firstChild);
                    box = host.querySelector<HTMLInputElement>(':scope > .nx-bulk-cell input.nx-bulk-box');
                    row.classList.add('nx-bulk-row');
                }
                if (box) box.checked = pickedRef.current.has(id);
                row.toggleAttribute('data-nx-picked', pickedRef.current.has(id));
                const table = row.closest('table');
                if (table) tables.add(table);
            });
            // "Select all on this page" in the header of the first column.
            tables.forEach((table) => {
                const th = table.tHead?.rows[0]?.cells[0] as HTMLElement | undefined;
                if (!th || th.querySelector(':scope > .nx-bulk-cell')) return;
                th.classList.add('nx-bulk-host');
                th.insertBefore(makeBox('all', 'Select this page', (on) => pageRef.current(on)), th.firstChild);
            });
            setOnPage((prev) => (prev.length === seen.length && prev.every((v, i) => v === seen[i]) ? prev : seen));
            syncHead(seen);
        };
        const schedule = () => {
            if (!frame) frame = requestAnimationFrame(scan);
        };
        const target = document.querySelector('.nx-content') ?? document.body;
        const observer = new MutationObserver(schedule);
        observer.observe(target, { childList: true, subtree: true });
        schedule();
        const esc = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && pickedRef.current.size && !document.querySelector('.nx-modal-wrap')) {
                pickedRef.current = new Set();
                setPicked([]);
                sync();
            }
        };
        window.addEventListener('keydown', esc);

        return () => {
            dead = true;
            observer.disconnect();
            window.removeEventListener('keydown', esc);
            if (frame) cancelAnimationFrame(frame);
            document.querySelectorAll('.nx-bulk-cell').forEach((n) => n.remove());
            document.querySelectorAll('.nx-bulk-host').forEach((n) => n.classList.remove('nx-bulk-host'));
            document.querySelectorAll('.nx-bulk-row').forEach((r) => {
                r.classList.remove('nx-bulk-row');
                r.removeAttribute('data-nx-picked');
            });
        };
    }, [kind]);

    const allOnPage = onPage.length > 0 && onPage.every((id) => picked.includes(id));
    const setPage = (on: boolean) => {
        const next = new Set(pickedRef.current);
        onPageRef.current.forEach((id) => (on ? next.add(id) : next.delete(id)));
        pickedRef.current = next;
        setPicked([...next]);
        sync();
    };
    pageRef.current = setPage;
    const pickPage = () => setPage(!allOnPage);
    const clear = () => {
        pickedRef.current = new Set();
        setPicked([]);
        sync();
    };
    const finished = () => {
        clear();
        // The panel's list has its own data: load the page again so the rows show the new state.
        window.location.reload();
    };

    const bar =
        picked.length > 0 ? (
            <div className={'nx-bulk-bar'} role={'toolbar'} aria-label={'Selected ' + kind}>
                <button type={'button'} className={'nx-bulk-all'} onClick={pickPage} disabled={!onPage.length} title={allOnPage ? 'Unselect this page' : 'Select this page'}>
                    <span className={'nx-bulk-tick'} data-on={allOnPage || undefined} data-some={(!allOnPage && picked.some((id) => onPage.includes(id))) || undefined} />
                    <span>{`${picked.length} selected`}</span>
                </button>
                {(
                    <>
                        <span className={'nx-bulk-sep'} aria-hidden />
                        {kind === 'servers' ? (
                            <>
                                <button type={'button'} className={'nx-bulk-act'} onClick={() => setDialog('suspend')}>
                                    <Fa icon={'ban'} /> <span>Suspend</span>
                                </button>
                                <button type={'button'} className={'nx-bulk-act'} onClick={() => setDialog('unsuspend')}>
                                    <Fa icon={'play'} /> <span>Unsuspend</span>
                                </button>
                                <button type={'button'} className={'nx-bulk-act is-danger'} onClick={() => setDialog('delete')}>
                                    <Fa icon={'trash-can'} /> <span>Delete</span>
                                </button>
                            </>
                        ) : (
                            <button type={'button'} className={'nx-bulk-act is-danger'} onClick={() => setDialog('delete-users')}>
                                <Fa icon={'user-xmark'} /> <span>Delete</span>
                            </button>
                        )}
                        <button type={'button'} className={'nx-bulk-act is-icon'} onClick={clear} title={'Clear the selection (Esc)'} aria-label={'Clear the selection'}>
                            <Fa icon={'xmark'} />
                        </button>
                    </>
                )}
            </div>
        ) : null;

    return (
        <>
            {bar && createPortal(bar, document.body)}
            {dialog === 'delete-users' && <UserDeleteDialog ids={picked} onClose={() => setDialog(null)} onDone={(r) => r.some((x) => x.ok) && finished()} />}
            {dialog && dialog !== 'delete-users' && <ServerActionDialog action={dialog} ids={picked} onClose={() => setDialog(null)} onDone={(r) => r.some((x) => x.ok) && finished()} />}
        </>
    );
}
