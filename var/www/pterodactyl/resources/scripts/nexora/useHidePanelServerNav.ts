/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:9148ba90e9
 */
import { useEffect } from 'react';
import type { RefObject } from 'react';

const ACCOUNT_SECTIONS = ['api', 'ssh', 'activity'];
const SECTIONS = ['files', 'databases', 'schedules', 'users', 'backups', 'network', 'startup', 'settings', 'activity'];

/**
 * When the server menu is in the Nexora sidebar, the panel's own server menu is hidden.
 * It is found by what it contains (links to at least four server sections), not by class
 * names, so it keeps working when the panel changes its markup.
 */
export default function useHidePanelServerNav(ref: RefObject<HTMLElement | null>, serverId: string | null) {
    useHidePanelNav(ref, serverId ? `/server/${serverId}/` : null, SECTIONS, 4);
}

/** The panel's account menu (Overview / API Credentials / SSH Keys / Activity), hidden on account pages. */
export function useHidePanelAccountNav(ref: RefObject<HTMLElement | null>, active: boolean) {
    useHidePanelNav(ref, active ? '/account/' : null, ACCOUNT_SECTIONS, 2);
}

function useHidePanelNav(ref: RefObject<HTMLElement | null>, prefix: string | null, sections: string[], min: number) {
    useEffect(() => {
        const root = ref.current;
        if (!root || !prefix) return;

        const sectionOf = (a: HTMLAnchorElement): string | null => {
            let path = '';
            try {
                path = new URL(a.href, window.location.origin).pathname;
            } catch {
                return null;
            }
            if (!path.startsWith(prefix)) return null;
            const section = path.slice(prefix.length).split('/')[0];
            return sections.includes(section) ? section : null;
        };

        const hide = () => {
            const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href]')).filter((a) => sectionOf(a));
            if (links.length < min) return;

            // The smallest element that holds links to at least four different sections.
            let node: HTMLElement | null = links[0].parentElement;
            while (node && node !== root) {
                const found = new Set(
                    Array.from(node.querySelectorAll<HTMLAnchorElement>('a[href]')).map(sectionOf).filter(Boolean)
                );
                if (found.size >= min) break;
                node = node.parentElement;
            }
            if (!node || node === root || node.dataset.nexoraHidden) return;

            // Also hide wrappers that only exist for the menu: a sticky column around it, or the
            // panel's collapsed "☰ Current page ⌄" toggle button that sits next to the links.
            let target: HTMLElement = node;
            const onlyMenu = (parent: HTMLElement, child: HTMLElement) =>
                Array.from(parent.children).every(
                    (c) => c === child || c.tagName === 'BUTTON' || (c as HTMLElement).hidden || c.getAttribute('aria-hidden') === 'true'
                );
            while (target.parentElement && target.parentElement !== root && onlyMenu(target.parentElement, target)) {
                target = target.parentElement;
            }

            target.dataset.nexoraHidden = 'server-nav';
            target.style.setProperty('display', 'none', 'important');

            // If the menu was a column of a grid, let the page content use the full width.
            const parent = target.parentElement;
            if (parent && getComputedStyle(parent).display.includes('grid')) {
                parent.style.setProperty('grid-template-columns', 'minmax(0, 1fr)', 'important');
                Array.from(parent.children).forEach((child) => {
                    if (child !== target) (child as HTMLElement).style.setProperty('grid-column', '1 / -1');
                });
            }
        };

        hide();
        const observer = new MutationObserver(() => hide());
        observer.observe(root, { childList: true, subtree: true });
        return () => observer.disconnect();
    }, [ref, prefix, sections, min]);
}
