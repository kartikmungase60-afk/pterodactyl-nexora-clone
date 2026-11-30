/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:4a999c831e
 */
import { request } from '@/nexora/dashboard/api';

export interface Profile {
    avatar: string;
    /** Cover image of Account → Overview (missing on older backends). */
    banner?: { url: string; position: number };
    name_first: string;
    name_last: string;
    username: string;
    email: string;
    admin: boolean;
    two_factor: boolean;
    created_at: string | null;
}

function xsrf(): string {
    const cookie = document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='));
    return cookie ? decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)) : '';
}

/** Updates the avatar / name everywhere on the page (sidebar, top bar...). */
export function publishMe(p: Profile) {
    const w = window as unknown as { NexoraConfig?: { me?: unknown } };
    if (w.NexoraConfig) {
        w.NexoraConfig.me = { avatar: p.avatar, first: p.name_first, last: p.name_last, username: p.username };
    }
    window.dispatchEvent(new Event('nexora:me'));
}

export const getProfile = () => request<Profile>('GET', '/nexora/api/account/profile');

export const saveProfile = (name_first: string, name_last: string) =>
    request<Profile>('POST', '/nexora/api/account/profile', { name_first, name_last });

export const removeBanner = () => request<Profile>('POST', '/nexora/api/account/banner/delete');

export const setBannerPosition = (position: number) => request<Profile>('POST', '/nexora/api/account/banner/position', { position });

export const removeAvatar = () => request<Profile>('POST', '/nexora/api/account/avatar/delete');

export async function uploadAvatar(file: File): Promise<Profile> {
    const body = new FormData();
    body.append('avatar', file);
    const response = await fetch('/nexora/api/account/avatar', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': xsrf() },
        body,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const message =
            data?.errors?.avatar?.[0] || data?.errors?.[0]?.detail || data?.message || `Upload failed (${response.status})`;
        throw new Error(message);
    }
    return data as Profile;
}

export interface SocialAccount {
    provider: 'google' | 'apple' | 'microsoft' | 'discord' | 'github' | 'gitlab' | 'facebook' | 'whmcs';
    label?: string;
    enabled: boolean;
    linked: boolean;
    email: string;
    name: string;
    avatar: string;
    via: '' | 'signup' | 'auto' | 'manual';
    linked_at: string;
    last_used: string;
}

export const getSocial = () => request<{ accounts: SocialAccount[]; email: string }>('GET', '/nexora/api/account/social');
export const unlinkSocial = (provider: string) => request<{ unlinked: boolean }>('POST', `/nexora/api/account/social/${provider}/unlink`);

export async function uploadBanner(file: File): Promise<Profile> {
    const body = new FormData();
    body.append('banner', file);
    const response = await fetch('/nexora/api/account/banner', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': xsrf() },
        body,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const message = data?.errors?.banner?.[0] || data?.errors?.[0]?.detail || data?.message || `Upload failed (${response.status})`;
        throw new Error(message);
    }
    return data as Profile;
}

export interface UserSession {
    id: number;
    current: boolean;
    browser: string;
    os: string;
    device: 'computer' | 'phone' | 'tablet';
    ip: string;
    last_active_at: string;
    created_at: string;
}

export interface SessionsData {
    max: number;
    sessions: UserSession[];
}

export const getSessions = () => request<SessionsData>('GET', '/nexora/api/account/sessions');

export const revokeSession = (id: number) => request<SessionsData>('POST', `/nexora/api/account/sessions/${id}/revoke`);

export const revokeOtherSessions = () => request<SessionsData>('POST', '/nexora/api/account/sessions/revoke-others');
