/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:2917f2d6ae
 */
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { bytes, mib, percent } from '@/nexora/dashboard/format';

/*
 * Resource Alerts addon (Theme Editor → Addons → Resource Alerts).
 * Warns the user when a server is close to its CPU, memory or disk limit:
 * a pop-up message and a banner under the stat cards of the Overview.
 */

export type AlertKey = 'cpu' | 'memory' | 'disk';
export type AlertLevel = 'warn' | 'crit';

export interface ResourceAlert {
    key: AlertKey;
    level: AlertLevel;
    pct: number;
    title: string;
    text: string;
}

interface Usage {
    cpu: number;
    memory: number;
    disk: number;
}

interface Limits {
    cpu?: number;
    memory?: number;
    disk?: number;
}

/** Per server and resource: when it went over the limit, what was shown and when. Lives outside React so the Overview and the Console never show the same pop-up twice. */
const memory = new Map<string, { since: number | null; level: AlertLevel | null; shownLevel: AlertLevel | null; shownAt: number }>();

const LABEL: Record<AlertKey, string> = { cpu: 'CPU', memory: 'Memory', disk: 'Disk' };

function describe(key: AlertKey, level: AlertLevel, pct: number, usage: Usage, limits: Limits): { title: string; text: string } {
    const p = `${Math.round(pct)}%`;
    if (key === 'memory') {
        const used = `${bytes(usage.memory)} of ${mib(limits.memory ?? 0)}`;
        return level === 'crit'
            ? { title: 'Memory almost full', text: `RAM is at ${p} (${used}). The server may crash or restart when it runs out of memory. Restart it, remove heavy plugins or mods, or upgrade your plan.` }
            : { title: 'High memory usage', text: `RAM is at ${p} (${used}). If it keeps growing the server may lag or crash.` };
    }
    if (key === 'cpu') {
        return level === 'crit'
            ? { title: 'CPU is overloaded', text: `CPU is at ${p} of your limit. The server is likely lagging. Check plugins, mods, loaded chunks or players that use a lot of power.` }
            : { title: 'High CPU load', text: `CPU is at ${p} of your limit. If it stays this high the server may start to lag.` };
    }
    const used = `${bytes(usage.disk)} of ${mib(limits.disk ?? 0)}`;
    return level === 'crit'
        ? { title: 'Disk almost full', text: `Disk is at ${p} (${used}). The server may fail to save worlds or start. Delete old backups, logs or unused files now.` }
        : { title: 'Disk space is running low', text: `Disk is at ${p} (${used}). Free some space soon: old backups, logs and unused files are a good start.` };
}

/**
 * Watches the live numbers of a server. Shows a pop-up when a resource stays above the warning
 * or critical level, repeats it after the cool-down while it stays high, and returns the alerts
 * that are active now (for the banner).
 */
export function useResourceAlerts(
    id: string,
    usage: Usage | null,
    limits: Limits | undefined,
    onOpen?: (path: string) => void
): ResourceAlert[] {
    const cfg = getNexoraConfig().resourceAlerts;
    const [alerts, setAlerts] = useState<ResourceAlert[]>([]);
    const signature = useRef('');
    const open = useRef(onOpen);
    open.current = onOpen;

    useEffect(() => {
        if (!cfg) {
            if (signature.current !== '') {
                signature.current = '';
                setAlerts([]);
            }
            return;
        }

        const now = Date.now();
        const active: ResourceAlert[] = [];
        const keys: AlertKey[] = (['memory', 'cpu', 'disk'] as AlertKey[]).filter((k) => cfg[k]);

        for (const key of keys) {
            const mk = `${id}:${key}`;
            const limit = key === 'memory' ? (limits?.memory ?? 0) * 1048576 : key === 'disk' ? (limits?.disk ?? 0) * 1048576 : limits?.cpu ?? 0;
            const value = usage ? usage[key] : 0;
            // no live numbers or no limit (unlimited): nothing to warn about
            if (!usage || limit <= 0) {
                memory.delete(mk);
                continue;
            }

            const pct = percent(value, limit);
            const rec = memory.get(mk) ?? { since: null, level: null, shownLevel: null, shownAt: 0 };
            const over: AlertLevel | null = pct >= cfg.crit ? 'crit' : pct >= cfg.warn ? 'warn' : null;

            if (over) {
                if (rec.since === null) rec.since = now;
                // it must stay high for a few seconds, so a short spike does not trigger a message
                if (now - rec.since >= cfg.sustain * 1000) rec.level = over;
            } else if (pct < cfg.warn - 3) {
                rec.since = null;
                rec.level = null;
                rec.shownLevel = null;
                rec.shownAt = 0;
                toast.dismiss(`nx-ra-${id}-${key}`);
            }

            if (rec.level) {
                const text = describe(key, rec.level, pct, usage, limits ?? {});
                active.push({ key, level: rec.level, pct, ...text });

                const escalated = rec.shownLevel !== rec.level && (rec.shownLevel === null || rec.level === 'crit');
                const repeat = rec.shownAt > 0 && now - rec.shownAt >= cfg.cooldown * 60000;
                if (cfg.toast && (escalated || repeat)) {
                    rec.shownLevel = rec.level;
                    rec.shownAt = now;
                    const options = {
                        id: `nx-ra-${id}-${key}`,
                        description: text.text,
                        duration: rec.level === 'crit' ? 20000 : 12000,
                        action:
                            key === 'disk' && open.current
                                ? { label: 'Open Files', onClick: () => open.current?.('/files') }
                                : undefined,
                    };
                    if (rec.level === 'crit') toast.error(text.title, options);
                    else toast.warning(text.title, options);
                }
            }
            memory.set(mk, rec);
        }

        const sig = active.map((a) => `${a.key}:${a.level}:${Math.round(a.pct)}`).join('|');
        if (sig !== signature.current) {
            signature.current = sig;
            setAlerts(active);
        }
    }, [id, cfg, usage?.cpu, usage?.memory, usage?.disk, limits?.cpu, limits?.memory, limits?.disk]);

    return cfg ? alerts : [];
}

/** Banner under the stat cards: one line per resource that is close to its limit. */
export function ResourceAlertBanner({ alerts, onOpen }: { alerts: ResourceAlert[]; onOpen?: (path: string) => void }) {
    const [dismissed, setDismissed] = useState<string[]>([]);
    const showBanner = getNexoraConfig().resourceAlerts?.banner !== false;
    const visible = !showBanner ? [] : alerts.filter((a) => !dismissed.includes(`${a.key}:${a.level}`));
    if (visible.length === 0) return null;

    return (
        <div className={'nx-ra-list'} role={'alert'}>
            {visible.map((a) => (
                <div key={a.key} className={'nx-ra'} data-level={a.level} data-key={a.key}>
                    <span className={'nx-ra-icon'}>
                        <Fa icon={a.level === 'crit' ? 'triangle-exclamation' : 'circle-exclamation'} />
                    </span>
                    <span className={'nx-ra-body'}>
                        <strong>
                            {a.title} <em>{LABEL[a.key]} {Math.round(a.pct)}%</em>
                        </strong>
                        <span>{a.text}</span>
                    </span>
                    {a.key === 'disk' && onOpen && (
                        <button type={'button'} className={'nx-ra-btn'} onClick={() => onOpen('/files')}>
                            Open Files
                        </button>
                    )}
                    <button
                        type={'button'}
                        className={'nx-ra-close'}
                        title={'Hide until it gets worse'}
                        aria-label={'Hide this warning'}
                        onClick={() => setDismissed((d) => [...d, `${a.key}:${a.level}`])}
                    >
                        <Fa icon={'xmark'} />
                    </button>
                </div>
            ))}
        </div>
    );
}
