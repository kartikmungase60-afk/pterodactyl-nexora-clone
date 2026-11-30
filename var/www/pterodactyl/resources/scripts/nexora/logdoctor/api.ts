/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5e530f96f4
 */
import { request } from '@/nexora/dashboard/api';

/* Log Doctor (1.8.29): known problems explained in the console, and console logs shared as a link. */

export type Severity = 'error' | 'warn' | 'info';

/** ['eula'] one-click fix, ['page', <server page>, <button>], ['files', <folder>, <button>] or []. */
export type DoctorAction = [] | ['eula'] | ['page', string, string] | ['files', string, string];

export interface DoctorRule {
    id: string;
    severity: Severity;
    /** '' = every game */
    game: string;
    pattern: string;
    title: string;
    text: string;
    fix: string[];
    action: DoctorAction;
}

export interface Finding {
    id: string;
    severity: Severity;
    title: string;
    text: string;
    fix: string[];
    action: DoctorAction;
    /** the console line it was found in */
    line: string;
    at: number;
}

export interface SharedLog {
    id: string;
    url: string;
    lines: number;
    views: number;
    problems: number;
    created_at: string;
    expires_at: string;
}

export const rulesKey = ['nexora', 'log-doctor', 'rules'] as const;
export const getRules = () => request<{ rules: DoctorRule[] }>('GET', '/nexora/api/log-doctor/rules');

const base = (id: string) => `/nexora/api/servers/${encodeURIComponent(id)}`;
export const sharedKey = (id: string) => ['nexora', 'log-doctor', 'shared', id] as const;
export const getShared = (id: string) => request<{ logs: SharedLog[] }>('GET', `${base(id)}/logs`);
export const shareLog = (id: string, lines: string[]) =>
    request<{ id: string; url: string; lines: number; findings: { title: string; severity: Severity }[]; expires_at: string }>('POST', `${base(id)}/logs`, { lines });
export const deleteShared = (id: string, log: string) => request<{ ok: boolean }>('POST', `${base(id)}/logs/${encodeURIComponent(log)}/delete`);
export const acceptEula = (id: string) => request<{ ok: boolean }>('POST', `${base(id)}/log-doctor/eula`);

const RANK: Record<Severity, number> = { error: 0, warn: 1, info: 2 };
export const bySeverity = (a: Finding, b: Finding) => RANK[a.severity] - RANK[b.severity] || b.at - a.at;

export interface CompiledRule extends DoctorRule {
    regex: RegExp;
}

export function compile(rules: DoctorRule[], game: string): CompiledRule[] {
    const out: CompiledRule[] = [];
    for (const r of rules) {
        if (r.game !== '' && game !== '' && r.game !== game) continue;
        try {
            out.push({ ...r, regex: new RegExp(r.pattern, 'i') });
        } catch {
            // a rule this browser can not read is skipped
        }
    }
    return out;
}

/** Fills {1}, {2} … and {java} (Java version from a class file version) with the parts of the line. */
export function fill(text: string, groups: string[]): string {
    let out = text.replace(/\{(\d)\}/g, (_, n: string) => groups[Number(n) - 1] ?? '');
    if (out.includes('{java}')) {
        const v = Number(groups[0] ?? 0);
        out = out.split('{java}').join(v > 44 ? String(v - 44) : 'newer');
    }
    return out.replace(/ {2,}/g, ' ').trim();
}

/** The first rule a line matches, as a finding (one problem per line: the more exact rule is listed first). */
export function match(rules: CompiledRule[], line: string, at: number): Finding | null {
    for (const r of rules) {
        const m = r.regex.exec(line);
        if (!m) continue;
        const groups = m.slice(1).filter((g): g is string => typeof g === 'string' && g !== '');
        return {
            id: r.id,
            severity: r.severity,
            title: fill(r.title, groups),
            text: fill(r.text, groups),
            fix: r.fix.map((f) => fill(f, groups)),
            action: r.action,
            line: line.length > 400 ? `${line.slice(0, 400)}…` : line,
            at,
        };
    }
    return null;
}
