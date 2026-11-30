/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:fbf2efce9c
 */
import { request, xsrfToken } from '@/nexora/dashboard/api';

/* Admin → Mail Templates (/?mails=admin). */

export interface MailBrand {
    enabled: string;
    preset: string;
    name: string;
    logo: string;
    logo_height: string;
    accent: string;
    accent2: string;
    button: 'filled' | 'pill' | 'outline';
    radius: string;
    footer: string;
    address: string;
    support: string;
    website: string;
    discord: string;
    from_name: string;
}

export interface MailPreset {
    label: string;
    header: 'bar' | 'banner' | 'center' | 'band' | 'plain';
    bg: string;
    card: string;
    border: string;
    title: string;
    text: string;
    muted: string;
    soft: string;
}

export interface MailTemplateValue {
    enabled: string;
    subject: string;
    preheader: string;
    heading: string;
    body: string;
    button: string;
    button_on: string;
}

export interface MailTemplateDef {
    key: string;
    group: string;
    name: string;
    icon: string;
    description: string;
    required: boolean;
    addon: 'billing' | 'free' | 'forum' | null;
    vars: string[];
    defaults: Pick<MailTemplateValue, 'subject' | 'preheader' | 'heading' | 'body' | 'button'>;
    value: MailTemplateValue;
}

export interface MailsData {
    brand: MailBrand;
    brandName: string;
    presets: Record<string, MailPreset>;
    templates: MailTemplateDef[];
    admin: string;
    mailer: string;
    from: string;
}

const base = '/nexora/api/admin/mails';
export const getMails = () => request<MailsData>('GET', base);
export const saveBrand = (brand: MailBrand) => request<{ brand: MailBrand; brandName: string }>('POST', `${base}/brand`, { brand });
export const saveTemplate = (key: string, template: MailTemplateValue) => request<{ value: MailTemplateValue }>('POST', `${base}/templates/${key}`, { template });
export const resetTemplate = (key: string) => request<{ value: MailTemplateValue }>('POST', `${base}/templates/${key}/reset`);
export const previewMail = (key: string, template: MailTemplateValue, brand: MailBrand) =>
    request<{ subject: string; html: string; text: string }>('POST', `${base}/preview`, { key, template, brand });
export const testMail = (key: string, template: MailTemplateValue, brand: MailBrand, to: string) =>
    request<{ sent: boolean; message: string }>('POST', `${base}/test`, { key, template, brand, to });

export async function uploadMailLogo(file: File): Promise<string> {
    const body = new FormData();
    body.append('file', file);
    const response = await fetch(`${base}/logo`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': xsrfToken() },
        body,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.errors?.file?.[0] || data?.errors?.[0]?.detail || data?.message || `Upload failed (${response.status})`);
    return (data as { url: string }).url;
}
