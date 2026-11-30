/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:25e645cc04
 */
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { EggLogo, kindVars } from '@/nexora/eggs';
import { getServerLooks } from '@/nexora/admin/adminApi';
import type { ServerLook } from '@/nexora/admin/adminApi';

/*
 * Admin → Servers (/panel/servers): the panel's own list stays as it is; every server row only gets
 * the logo of its egg next to the name and the egg's background behind the row.
 * Works on the rows as they appear (pages, search, sorting), so it needs no change of the panel's list.
 */

const LINK = /^\/panel\/servers\/(\d+)$/;

export default function AdminServerLooks() {
    useEffect(() => {
        const looks = new Map<number, ServerLook>();
        const asked = new Set<number>();
        const roots = new Set<Root>();
        let frame = 0;
        let dead = false;

        const rowOf = (a: HTMLAnchorElement): HTMLElement | null => a.closest('tr') ?? a.closest('li, article, [role="row"]');

        const decorate = (row: HTMLElement, a: HTMLAnchorElement, id: number) => {
            const info = looks.get(id);
            if (!info) return;
            const look = info.look;
            if (row.dataset.nxEgg !== String(id)) {
                row.dataset.nxEgg = String(id);
                row.classList.add('nx-sr');
                if (look.image) {
                    row.style.setProperty('--nx-sr-img', `url("${look.image}")`);
                    row.dataset.nxImg = '';
                } else {
                    row.removeAttribute('data-nx-img');
                }
                const vars = kindVars(look.kind) as Record<string, string> | undefined;
                if (vars) Object.entries(vars).forEach(([k, v]) => row.style.setProperty(k, v));
            }
            if (!row.querySelector('.nx-sr-logo')) {
                const host = document.createElement('span');
                host.className = 'nx-sr-logo';
                host.title = info.egg;
                a.parentElement?.insertBefore(host, a);
                const root = createRoot(host);
                roots.add(root);
                root.render(<EggLogo server={look} fallback={'server'} />);
            }
        };

        const scan = () => {
            frame = 0;
            if (dead) return;
            const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('.nx-content a[href^="/panel/servers/"]'));
            const rows: [HTMLElement, HTMLAnchorElement, number][] = [];
            for (const a of links) {
                const m = (a.getAttribute('href') ?? '').match(LINK);
                if (!m) continue;
                const row = rowOf(a);
                // One logo per row: the first link of the row (the name).
                if (!row || rows.some(([r]) => r === row)) continue;
                rows.push([row, a, Number(m[1])]);
            }
            const missing = rows.map(([, , id]) => id).filter((id) => !looks.has(id) && !asked.has(id));
            rows.forEach(([row, a, id]) => decorate(row, a, id));
            if (missing.length > 0) {
                missing.forEach((id) => asked.add(id));
                getServerLooks(missing)
                    .then((data) => {
                        Object.entries(data).forEach(([id, v]) => looks.set(Number(id), v));
                        if (!dead) schedule();
                    })
                    .catch(() => missing.forEach((id) => asked.delete(id)));
            }
        };
        const schedule = () => {
            if (!frame) frame = requestAnimationFrame(scan);
        };

        const target = document.querySelector('.nx-content') ?? document.body;
        const observer = new MutationObserver(schedule);
        observer.observe(target, { childList: true, subtree: true });
        schedule();

        return () => {
            dead = true;
            observer.disconnect();
            if (frame) cancelAnimationFrame(frame);
            // React must not be unmounted while it renders: do it after this tick.
            setTimeout(() => roots.forEach((r) => r.unmount()), 0);
            document.querySelectorAll('.nx-sr-logo').forEach((n) => n.remove());
            document.querySelectorAll<HTMLElement>('.nx-sr').forEach((r) => {
                r.classList.remove('nx-sr');
                r.removeAttribute('data-nx-egg');
                r.removeAttribute('data-nx-img');
            });
        };
    }, []);

    return null;
}
