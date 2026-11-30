/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */
/**
 * 1.8.41 Premium Addons: the runtime the addon scripts talk to.
 *
 * The theme loads dist/addon.js of every installed and licensed addon (window.NexoraConfig.premium) once the panel has
 * started. An addon script calls window.NexoraAPI.register({...}) and gets React, the theme's UI parts and helpers, so
 * it needs no build step on the panel and no rebuild of the theme.
 */
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { Component, useSyncExternalStore } from 'react';
import type { ComponentType, ErrorInfo, ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { can, request } from '@/nexora/dashboard/api';
import type { ServerDetails } from '@/nexora/dashboard/api';
import { useServerDetails } from '@/nexora/useServer';
import { askConfirm, askText } from '@/nexora/dialog';
import { copyText, useCopy } from '@/nexora/clipboard';
import { Bar, Btn, Card, Empty, ErrorRow, Field, Kebab, Modal, Search, Skeleton, Toggle, clientApi, errorText, relTime } from '@/nexora/server/ui';

export type ServerPageGroup = 'overview' | 'management' | 'configuration' | 'access' | 'extras';

export interface ServerPageDef {
    /** Unique per addon; the page lives on /server/<id>/x-<id>. */
    id: string;
    label: string;
    /** Font Awesome icon name. */
    icon: string;
    group?: ServerPageGroup;
    /** Show the page for this server only when true (game, permissions...). */
    when?: (server: ServerDetails) => boolean;
    component: ComponentType<{ serverId: string; server: ServerDetails }>;
}

/** 1.8.43: a page outside the server area, on /?x=<id> (admin: only for administrators). */
export interface GlobalPageDef {
    id: string;
    label: string;
    icon: string;
    /** Only root administrators may open it; it is listed under Admin in the sidebar. */
    admin?: boolean;
    /** Show a sidebar entry (default true). */
    menu?: boolean;
    component: ComponentType;
}

/** 1.8.43: values an addon may change for a server (identifier, current value) -> new value or undefined to keep. */
export type FilterName = 'server.image' | 'server.icon' | 'server.accent' | 'server.tagline';
export type FilterFn = (serverId: string, current: string | null | undefined) => string | null | undefined;

/** 1.8.43: places in the theme where addons render their own parts. */
export type SlotName = 'page.top' | 'topbar.actions' | 'dashboard.top' | 'server.top' | 'account.top';

export interface AddonDef {
    id: string;
    serverPages?: ServerPageDef[];
    /** Mounted once for the whole signed-in panel (pop-ups, palettes, style injectors). */
    overlays?: ComponentType[];
    pages?: GlobalPageDef[];
    filters?: Partial<Record<FilterName, FilterFn>>;
    slots?: Partial<Record<SlotName, ComponentType<{ serverId?: string }>>>;
    /** Keyboard shortcuts the addon takes over from the theme, e.g. ['mod+k']. */
    shortcuts?: string[];
}

interface Registry {
    addons: Map<string, AddonDef>;
    pages: (ServerPageDef & { addon: string })[];
    global: (GlobalPageDef & { addon: string })[];
}

const registry: Registry = { addons: new Map(), pages: [], global: [] };
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
    version++;
    listeners.forEach((l) => l());
};

/** Re-renders when an addon registers (menus, pages). */
export function usePremiumVersion(): number {
    return useSyncExternalStore(
        (cb) => {
            listeners.add(cb);
            return () => listeners.delete(cb);
        },
        () => version,
    );
}

export function premiumPages(server: ServerDetails | undefined): (ServerPageDef & { addon: string })[] {
    if (!server) return [];
    return registry.pages.filter((p) => {
        try {
            return !p.when || p.when(server);
        } catch {
            return false;
        }
    });
}

export function premiumPage(section: string): (ServerPageDef & { addon: string }) | null {
    if (!section.startsWith('x-')) return null;
    return registry.pages.find((p) => p.id === section.slice(2)) ?? null;
}

/** 1.8.43: global addon pages the user may open (admin pages only for administrators). */
export function premiumGlobalPages(admin: boolean): (GlobalPageDef & { addon: string })[] {
    return registry.global.filter((p) => !p.admin || admin);
}

export function premiumGlobalPage(id: string | null): (GlobalPageDef & { addon: string }) | null {
    return id ? registry.global.find((p) => p.id === id) ?? null : null;
}

/** Runs the filters of every addon over a server value (first addon that answers wins). */
export function premiumFilter(name: FilterName, serverId: string | undefined | null, current: string | null | undefined): string | null | undefined {
    if (!serverId) return current;
    let value = current;
    registry.addons.forEach((a) => {
        const fn = a.filters?.[name];
        if (!fn) return;
        try {
            const next = fn(serverId, value);
            if (next !== undefined) value = next;
        } catch {
            /* a broken filter keeps the value */
        }
    });
    return value;
}

/** True when an addon took this shortcut over (e.g. Spotlight takes 'mod+k' from the top bar search). */
export function premiumClaims(shortcut: string): boolean {
    let claimed = false;
    registry.addons.forEach((a) => {
        if (a.shortcuts?.includes(shortcut)) claimed = true;
    });
    return claimed;
}

/** Everything the addons put into one slot. */
export function PremiumSlot({ name, serverId }: { name: SlotName; serverId?: string }) {
    usePremiumVersion();
    const parts: [string, ComponentType<{ serverId?: string }>][] = [];
    registry.addons.forEach((a) => {
        const C = a.slots?.[name];
        if (C) parts.push([a.id, C]);
    });
    if (!parts.length) return null;
    return (
        <>
            {parts.map(([id, C]) => (
                <Boundary key={id} name={id} quiet>
                    <C serverId={serverId} />
                </Boundary>
            ))}
        </>
    );
}

/** The overlays of every addon, mounted once in the shell. */
export function PremiumOverlays() {
    usePremiumVersion();
    const parts: [string, ComponentType][] = [];
    registry.addons.forEach((a) => (a.overlays ?? []).forEach((C, i) => parts.push([`${a.id}-${i}`, C])));
    return (
        <>
            {parts.map(([key, C]) => (
                <Boundary key={key} name={key} quiet>
                    <C />
                </Boundary>
            ))}
        </>
    );
}

function register(def: AddonDef): void {
    if (!def || typeof def.id !== 'string' || !/^[a-z][a-z0-9-]{1,30}$/.test(def.id)) {
        console.warn('[Nexora] An addon tried to register without a valid id.');
        return;
    }
    const allowed = (getNexoraConfig().premium ?? []).some((a) => a.id === def.id);
    if (!allowed) {
        console.warn(`[Nexora] Addon "${def.id}" is not installed with a valid license.`);
        return;
    }
    registry.addons.set(def.id, def);
    registry.pages = registry.pages.filter((p) => p.addon !== def.id);
    (def.serverPages ?? []).forEach((p) => {
        if (!/^[a-z][a-z0-9-]{1,40}$/.test(p.id) || registry.pages.some((x) => x.id === p.id)) return;
        registry.pages.push({ ...p, addon: def.id });
    });
    registry.global = registry.global.filter((p) => p.addon !== def.id);
    (def.pages ?? []).forEach((p) => {
        if (!/^[a-z][a-z0-9-]{1,40}$/.test(p.id) || registry.global.some((x) => x.id === p.id)) return;
        registry.global.push({ ...p, addon: def.id });
    });
    emit();
}

/** Everything an addon script may use. Kept stable: addons are built against it. */
function api() {
    return {
        /** 2 since Nexora 1.8.43: overlays, global pages, filters, slots, shortcuts, refresh(). */
        version: 2,
        theme: (window as unknown as { NexoraThemeVersion?: string }).NexoraThemeVersion ?? '',
        React,
        jsxRuntime,
        register,
        /** Re-render the theme parts that read addon data (filters changed, e.g. a new server banner). */
        refresh: emit,
        /** The signed-in user (from the panel's own store). */
        user: currentUser,
        settings: (id: string): Record<string, string> => (getNexoraConfig().premium ?? []).find((a) => a.id === id)?.settings ?? {},
        request,
        clientApi,
        can,
        errorText,
        relTime,
        copyText,
        toast,
        askConfirm,
        askText,
        hooks: { useQuery, useMutation, useQueryClient, useNavigate, useServerDetails, useCopy, usePremiumVersion },
        ui: { Fa, Btn, Card, Bar, Empty, ErrorRow, Field, Kebab, Modal, Search, Skeleton, Toggle },
    };
}

export type NexoraAPI = ReturnType<typeof api>;

/** The signed-in user as the panel boots it (window.PterodactylUser), or null. */
function currentUser(): { id: number; uuid: string; username: string; email: string; admin: boolean } | null {
    const u = (window as unknown as { PterodactylUser?: Record<string, unknown> }).PterodactylUser;
    if (!u) return null;
    return {
        id: Number(u.id ?? 0),
        uuid: String(u.uuid ?? ''),
        username: String(u.username ?? ''),
        email: String(u.email ?? ''),
        admin: Boolean(u.root_admin ?? u.rootAdmin ?? false),
    };
}

let booted = false;

/** Loads the addon scripts and styles once the panel runs. */
export function bootPremium(): void {
    if (booted || typeof window === 'undefined') return;
    booted = true;
    const list = getNexoraConfig().premium ?? [];
    (window as unknown as { NexoraAPI: NexoraAPI }).NexoraAPI = api();
    list.forEach((a) => {
        if (a.css && !document.querySelector(`link[data-nexora-addon="${a.id}"]`)) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = a.css;
            link.dataset.nexoraAddon = a.id;
            document.head.appendChild(link);
        }
        if (a.js && !document.querySelector(`script[data-nexora-addon="${a.id}"]`)) {
            const script = document.createElement('script');
            script.src = a.js;
            script.async = true;
            script.dataset.nexoraAddon = a.id;
            script.onerror = () => console.warn(`[Nexora] The script of addon "${a.id}" could not be loaded.`);
            document.head.appendChild(script);
        }
    });
}

/** A page of an addon, in an error boundary so a broken addon never breaks the panel. */
class Boundary extends Component<{ name: string; children: ReactNode; quiet?: boolean }, { error: Error | null }> {
    state = { error: null as Error | null };
    static getDerivedStateFromError(error: Error) {
        return { error };
    }
    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error(`[Nexora] Addon page "${this.props.name}" crashed`, error, info.componentStack);
    }
    render() {
        if (this.state.error && this.props.quiet) return null;
        if (this.state.error) {
            return (
                <div className={'nx-page'}>
                    <Card>
                        <Empty icon={'triangle-exclamation'} title={`${this.props.name} stopped working`} text={this.state.error.message || 'Reload the page to try again.'}>
                            <Btn icon={'rotate-right'} onClick={() => this.setState({ error: null })}>
                                Try again
                            </Btn>
                        </Empty>
                    </Card>
                </div>
            );
        }
        return this.props.children;
    }
}

export function PremiumServerPage({ serverId, section }: { serverId: string; section: string }) {
    usePremiumVersion();
    const { data: server } = useServerDetails(serverId);
    const page = premiumPage(section);
    if (!server) return <div className={'nx-page'} aria-busy />;
    if (!page || (page.when && !page.when(server))) {
        return (
            <div className={'nx-page'}>
                <Card>
                    <Empty icon={'puzzle-piece'} title={'This page is not available'} text={'The addon is not installed, not licensed or not made for this server.'} />
                </Card>
            </div>
        );
    }
    const Page = page.component;
    return (
        <Boundary name={page.label}>
            <Page serverId={serverId} server={server} />
        </Boundary>
    );
}

/** 1.8.43: an addon page outside the server area (/?x=<id>). */
export function PremiumGlobalPage({ id, admin }: { id: string; admin: boolean }) {
    usePremiumVersion();
    const page = premiumGlobalPage(id);
    if (!page || (page.admin && !admin)) {
        const loading = (getNexoraConfig().premium ?? []).length > 0 && registry.addons.size < (getNexoraConfig().premium ?? []).length;
        if (loading) return <div className={'nx-page'} aria-busy />;
        return (
            <div className={'nx-page'}>
                <Card>
                    <Empty icon={'puzzle-piece'} title={'This page is not available'} text={'The addon is not installed, not active or not for your account.'} />
                </Card>
            </div>
        );
    }
    const Page = page.component;
    return (
        <Boundary name={page.label}>
            <Page />
        </Boundary>
    );
}
