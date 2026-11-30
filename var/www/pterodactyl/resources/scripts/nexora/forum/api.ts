/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:3793718819
 */
import { request, xsrfToken } from '@/nexora/dashboard/api';

/* Community Forum (/?forum=1) and Admin -> Forum (/?forum=admin). */

export interface ForumAuthor {
    id: number;
    username: string;
    name: string;
    avatar: string;
    verified: boolean;
    staff: boolean;
    /** Staff label ("Admin") for administrators, '' otherwise. */
    role: string;
    /** 1.8.22: colour of an own role (Admin → Roles). */
    roleColor?: string;
    /** Custom title given by an admin ("Helper"). */
    title: string;
    posts: number;
    joined: string | null;
    deleted: boolean;
}

export interface ForumCategory {
    id: number;
    slug: string;
    name: string;
    description: string;
    icon: string;
    color: string;
    staffOnly: boolean;
    threads: number;
    posts: number;
    solved: number;
    latest: { id: number; title: string; at: string | null; user: ForumAuthor | null } | null;
}

export interface ForumSettingsPublic {
    title: string;
    intro: string;
    rules: string;
    images: boolean;
    maxImages: number;
    likes: boolean;
    solutions: boolean;
    links: boolean;
    filter: boolean;
}

export interface ForumHome {
    categories: ForumCategory[];
    stats: { threads: number; posts: number; solved: number; members: number; today: number };
    helpers: (ForumAuthor & { replies: number })[];
    me: ForumAuthor & { canPost: boolean; blocked: string | null };
    settings: ForumSettingsPublic;
}

export interface ThreadRow {
    id: number;
    title: string;
    excerpt: string;
    category: { slug: string; name: string; color: string; icon: string };
    author: ForumAuthor | null;
    lastUser: ForumAuthor | null;
    pinned: boolean;
    locked: boolean;
    solved: boolean;
    views: number;
    replies: number;
    likes: number;
    images: number;
    createdAt: string | null;
    lastPostAt: string | null;
}

export interface ThreadList {
    threads: ThreadRow[];
    page: number;
    pages: number;
    total: number;
}

export interface ForumPost {
    id: number;
    body: string;
    images: string[];
    author: ForumAuthor | null;
    createdAt: string | null;
    editedAt: string | null;
    likes: number;
    liked: boolean;
    solution: boolean;
    canEdit: boolean;
    canDelete: boolean;
}

export interface ThreadDetail {
    thread: {
        id: number;
        title: string;
        body: string;
        images: string[];
        author: ForumAuthor | null;
        category: { id: number; slug: string; name: string; color: string; icon: string } | null;
        pinned: boolean;
        locked: boolean;
        solved: boolean;
        solutionId: number | null;
        views: number;
        replies: number;
        likes: number;
        liked: boolean;
        createdAt: string | null;
        editedAt: string | null;
        canEdit: boolean;
        canDelete: boolean;
        canSolve: boolean;
        canReply: boolean;
    };
    posts: ForumPost[];
    staff: boolean;
    blocked: string | null;
}

export type ThreadFilter = 'all' | 'unsolved' | 'solved' | 'unanswered' | 'mine';
export type ThreadSort = 'activity' | 'new' | 'replies' | 'views';

const BASE = '/nexora/api/forum';

export const getForum = () => request<ForumHome>('GET', BASE);

export const listThreads = (p: { category?: string; q?: string; filter?: ThreadFilter; sort?: ThreadSort; page?: number }) => {
    const qs = new URLSearchParams();
    if (p.category) qs.set('category', p.category);
    if (p.q) qs.set('q', p.q);
    if (p.filter && p.filter !== 'all') qs.set('filter', p.filter);
    if (p.sort && p.sort !== 'activity') qs.set('sort', p.sort);
    if (p.page && p.page > 1) qs.set('page', String(p.page));
    return request<ThreadList>('GET', `${BASE}/threads${qs.toString() ? `?${qs}` : ''}`);
};

export const getThread = (id: number) => request<ThreadDetail>('GET', `${BASE}/threads/${id}`);
export const editThread = (id: number, title: string, body: string) => request<unknown>('POST', `${BASE}/threads/${id}/edit`, { title, body });
export const deleteThread = (id: number) => request<unknown>('POST', `${BASE}/threads/${id}/delete`);
export const setSolution = (id: number, post: number | null) => request<{ solved: boolean; solutionId: number | null }>('POST', `${BASE}/threads/${id}/solution`, { post });
export const moderateThread = (id: number, data: { pinned?: boolean; locked?: boolean; solved?: boolean; category?: string }) =>
    request<unknown>('POST', `${BASE}/threads/${id}/moderate`, data);
export const editPost = (id: number, body: string) => request<unknown>('POST', `${BASE}/posts/${id}/edit`, { body });
export const deletePost = (id: number) => request<unknown>('POST', `${BASE}/posts/${id}/delete`);
export const toggleLike = (target: 'thread' | 'post', id: number) => request<{ liked: boolean; likes: number }>('POST', `${BASE}/like`, { target, id });
export const reportContent = (thread: number, post: number | null, reason: string) =>
    request<{ ok: boolean; message: string }>('POST', `${BASE}/report`, { thread, post, reason });

/** Multipart POST (text + pictures). Errors carry the server's message (e.g. the word filter). */
async function postForm<T>(url: string, fields: Record<string, string>, images: File[]): Promise<T> {
    const body = new FormData();
    Object.entries(fields).forEach(([k, v]) => body.append(k, v));
    images.forEach((f) => body.append('images[]', f));
    const response = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': xsrfToken() },
        body,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const errors = data?.errors;
        const first =
            errors && typeof errors === 'object' && !Array.isArray(errors)
                ? Object.values(errors as Record<string, string[]>)[0]?.[0]
                : Array.isArray(errors)
                  ? errors[0]?.detail
                  : undefined;
        throw new Error(first || data?.message || (response.status === 413 ? 'The pictures are too large.' : `Request failed (${response.status})`));
    }
    return data as T;
}

export const createThread = (category: string, title: string, body: string, images: File[]) =>
    postForm<{ id: number }>(`${BASE}/threads`, { category, title, body }, images);
export const replyThread = (id: number, body: string, images: File[]) => postForm<{ id: number }>(`${BASE}/threads/${id}/reply`, { body }, images);

/* ------------------------------------------------------------------ admin */

export interface ForumSettings {
    title: string;
    intro: string;
    rules: string;
    who_can_post: 'all' | 'customers' | 'staff';
    images: string;
    max_images: string;
    allow_links: string;
    likes: string;
    solutions: string;
    edit_minutes: string;
    slow_mode: string;
    filter: string;
    filter_mode: 'block' | 'mask';
    filter_langs: string;
    filter_insults: string;
    filter_words: string;
    filter_allowed: string;
    auto_mute: string;
    mute_hours: string;
    verified_admins: string;
    badge_color: string;
    badge_label: string;
    staff_label: string;
    email_replies: string;
}

export interface AdminCategory {
    id: number;
    name: string;
    slug: string;
    description: string;
    icon: string;
    color: string;
    staffOnly: boolean;
    threads: number;
}

export interface ForumAdminData {
    settings: ForumSettings;
    defaults: ForumSettings;
    languages: Record<string, { label: string; profanity: number; insults: number }>;
    categories: AdminCategory[];
    stats: { threads: number; posts: number; reports: number; flags: number; banned: number; verified: number };
    enabled: boolean;
}

export interface ForumBan {
    until: string | null;
    reason: string;
    permanent: boolean;
}

export interface AdminMember extends ForumAuthor {
    email: string;
    manualVerified: boolean;
    ban: ForumBan | null;
    flags: number;
}

export interface ForumReport {
    id: number;
    reason: string;
    status: 'open' | 'closed';
    threadId: number;
    postId: number | null;
    title: string;
    content: string;
    reporter: ForumAuthor | null;
    author: ForumAuthor | null;
    createdAt: string | null;
}

export interface ForumFlag {
    id: number;
    user: ForumAuthor | null;
    words: string[];
    excerpt: string;
    createdAt: string | null;
}

const ADMIN = '/nexora/api/admin/forum';
export const getForumAdmin = () => request<ForumAdminData>('GET', ADMIN);
export const saveForumSettings = (settings: ForumSettings) => request<{ settings: ForumSettings }>('POST', `${ADMIN}/settings`, { settings });
export const saveCategory = (c: Partial<AdminCategory>) => request<{ categories: AdminCategory[] }>('POST', `${ADMIN}/categories`, c);
export const orderCategories = (ids: number[]) => request<{ categories: AdminCategory[] }>('POST', `${ADMIN}/categories/order`, { ids });
export const deleteCategory = (id: number, moveTo: number | null) => request<{ categories: AdminCategory[] }>('POST', `${ADMIN}/categories/${id}/delete`, { move_to: moveTo });
export const listMembers = (q: string) => request<{ members: AdminMember[] }>('GET', `${ADMIN}/members${q ? `?q=${encodeURIComponent(q)}` : ''}`);
export const saveMember = (id: number, data: { verified?: boolean; title?: string; ban?: 'none' | 'hours' | 'permanent'; hours?: number; reason?: string }) =>
    request<{ member: AdminMember }>('POST', `${ADMIN}/members/${id}`, data);
export const listReports = (status: 'open' | 'closed') => request<{ reports: ForumReport[] }>('GET', `${ADMIN}/reports?status=${status}`);
export const handleReport = (id: number, action: 'dismiss' | 'delete') => request<unknown>('POST', `${ADMIN}/reports/${id}`, { action });
export const listFlags = () => request<{ flags: ForumFlag[] }>('GET', `${ADMIN}/flags`);
export const clearFlags = () => request<unknown>('POST', `${ADMIN}/flags/clear`);
export const testFilter = (text: string, settings: ForumSettings) =>
    request<{ blocked: string[]; masked: string | null }>('POST', `${ADMIN}/filter/test`, { text, settings });
