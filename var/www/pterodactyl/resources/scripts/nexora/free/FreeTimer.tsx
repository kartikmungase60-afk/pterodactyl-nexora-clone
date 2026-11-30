/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:9bfbfd7ff8
 */
import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { useServerDetails } from '@/nexora/useServer';
import type { FreeInfo } from '@/nexora/free/api';
import { hoursText, leftText, renewFree } from '@/nexora/free/api';

/*
 * Free Servers addon: the renew countdown and the Renew button. Shown next to Kill on the
 * server pages, as a chip on the dashboard cards and on the Free Servers page.
 *
 * 1.64.0: only the renew timer is left (the player activity mode was removed). When the timer runs out
 * the server is switched off and stays off until it is renewed. The look comes from the Theme Editor
 * (Addons -> Free Servers -> Look): countdown, progress bar or ring, colour, button text, badge, notice.
 */

/** The look settings, with defaults. */
export function freeLook() {
    const c = getNexoraConfig().freeServers;
    return {
        style: c?.timerStyle ?? 'button',
        accent: c?.accent || '#22c55e',
        label: c?.renewLabel || 'Renew',
        badge: c?.badge ?? 'Free',
        notice: c?.notice !== false,
        noticeText: c?.noticeText ?? '',
    };
}

/** Seconds left until `iso`, ticking every second, corrected by the server clock in `now`. */
export function useSecondsLeft(iso: string | null | undefined, now: string | undefined): number | null {
    const skew = useMemo(() => (now ? Date.parse(now) - Date.now() : 0), [now]);
    const target = iso ? Date.parse(iso) : NaN;
    const calc = () => (Number.isFinite(target) ? (target - (Date.now() + skew)) / 1000 : null);
    const [left, setLeft] = useState<number | null>(calc);
    useEffect(() => {
        setLeft(calc());
        if (!Number.isFinite(target)) return;
        const t = setInterval(() => setLeft(calc()), 1000);
        return () => clearInterval(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target, skew]);
    return left;
}

/** Switched off (timer ran out) or suspended. */
const isOff = (free: FreeInfo) => free.suspended || Boolean(free.stopped);

/** "ok" (plenty of time), "warn" (under the reminder time), "bad" (under 5 minutes or switched off). */
export function freeTone(free: FreeInfo, left: number | null): 'ok' | 'warn' | 'bad' {
    if (isOff(free)) return 'bad';
    if (left === null) return 'ok';
    if (left <= 300) return 'bad';
    if (left <= free.remind_minutes * 60) return 'warn';
    return 'ok';
}

/** Renew request + refresh of everything that shows the timer. */
export function useRenew(id: string) {
    const queryClient = useQueryClient();
    const [busy, setBusy] = useState(false);
    const renew = (e?: MouseEvent) => {
        e?.preventDefault();
        e?.stopPropagation();
        if (busy) return;
        setBusy(true);
        renewFree(id)
            .then((r) => {
                const wasOff = (() => {
                    const old = queryClient.getQueryData(['nexora', 'server', id]) as { free?: FreeInfo } | undefined;
                    return old?.free ? isOff(old.free) : false;
                })();
                queryClient.setQueryData(['nexora', 'server', id], (old: unknown) => (old && typeof old === 'object' ? { ...old, free: r.free } : old));
                queryClient.invalidateQueries({ queryKey: ['nexora', 'dashboard'] });
                queryClient.invalidateQueries({ queryKey: ['nexora', 'free'] });
                queryClient.invalidateQueries({ queryKey: ['nexora', 'stats', id] });
                toast.success(
                    wasOff && r.free.start_after_renew !== false
                        ? `Server renewed for ${hoursText(r.free.renew_minutes)} and starting.`
                        : wasOff
                          ? `Server renewed for ${hoursText(r.free.renew_minutes)}. You can start it now.`
                          : `Server renewed for ${hoursText(r.free.renew_minutes)}.`
                );
            })
            .catch((err: Error) => {
                toast.error(err.message);
                // The cooldown may differ from what the browser thinks: look again.
                queryClient.invalidateQueries({ queryKey: ['nexora', 'server', id] });
                queryClient.invalidateQueries({ queryKey: ['nexora', 'dashboard'] });
                queryClient.invalidateQueries({ queryKey: ['nexora', 'free'] });
            })
            .finally(() => setBusy(false));
    };
    return { busy, renew };
}

/** Short status text of a free server, and how full the timer still is (0..1). */
export function useFreeText(free: FreeInfo | null | undefined) {
    const off = free ? isOff(free) : false;
    const expires = useSecondsLeft(free && !off ? free.expires_at : null, free?.now);
    const deletes = useSecondsLeft(free && off ? free.delete_at : null, free?.now);
    // Seconds until Renew can be pressed again; > 0 means the button is locked.
    const renewIn = useSecondsLeft(free && !off ? (free.renew_at ?? null) : null, free?.now);
    if (!free) return null;
    if (off) {
        return {
            icon: 'power-off',
            label: free.suspended ? 'Suspended' : 'Switched off',
            value: deletes !== null ? (deletes > 0 ? `deleted in ${leftText(deletes)}` : 'deleting…') : 'renew to start',
            tone: 'bad' as const,
            renew: true,
            locked: false,
            renewIn: null as number | null,
            fill: 0,
            off: true,
        };
    }
    const total = Math.max(60, free.renew_minutes * 60);
    return {
        icon: 'hourglass-half',
        label: expires !== null && expires <= 0 ? 'Time is up' : 'Expires in',
        value: expires === null ? '—' : expires <= 0 ? 'switching off…' : leftText(expires),
        tone: freeTone(free, expires),
        renew: true,
        locked: renewIn !== null && renewIn > 0,
        renewIn,
        fill: expires === null ? 1 : Math.max(0, Math.min(1, expires / total)),
        off: false,
    };
}

/** The rule in one sentence, shown as a tooltip and in the notice. */
function ruleText(free: FreeInfo): string {
    const after = free.expire_action === 'suspend' ? 'it is switched off and locked' : 'it is switched off';
    return `This free server must be renewed every ${hoursText(free.renew_minutes)}, otherwise ${after}. Renew can be pressed once every ${hoursText(free.cooldown_minutes)}.`;
}

/** A small ring that empties with the time left. */
function Ring({ fill, icon, spin }: { fill: number; icon: string; spin?: boolean }) {
    const r = 15;
    const c = 2 * Math.PI * r;
    return (
        <span className={'nx-free-ring'} aria-hidden>
            <svg viewBox={'0 0 36 36'}>
                <circle cx={18} cy={18} r={r} className={'nx-free-ring-track'} />
                <circle cx={18} cy={18} r={r} className={'nx-free-ring-fill'} strokeDasharray={`${(c * fill).toFixed(2)} ${c.toFixed(2)}`} />
            </svg>
            <Fa icon={icon} className={spin ? 'fa-spin' : undefined} />
        </span>
    );
}

/**
 * Next to Start / Restart / Stop / Kill: ONE button. It shows the countdown; with the mouse over it
 * it says "Renew". After a renew it is locked and shows when Renew can be pressed again. A switched off
 * server shows "Switched off" and Renew starts it again. Renders nothing for servers that are not free servers.
 */
export function FreeRenewControl({ id }: { id: string }) {
    const { data: server, refetch } = useServerDetails(id);
    const free = server?.free ?? null;
    const text = useFreeText(free);
    const { busy, renew } = useRenew(id);
    const look = freeLook();
    const timeUp = text?.label === 'Time is up';

    // When the timer runs out, look again a little later: the scheduler switches the server off.
    useEffect(() => {
        if (!timeUp) return;
        const t = setTimeout(() => void refetch(), 75_000);
        return () => clearTimeout(t);
    }, [timeUp, refetch]);

    if (!free || !text) return null;
    const vars = { '--nx-free-accent': look.accent, '--nx-free-fill': text.fill } as CSSProperties;

    if (!(text.renew && free.can_renew)) {
        return (
            <div className={'nx-free-ctl'} data-tone={text.tone} data-style={look.style} style={vars}>
                <span className={'nx-free-timer'} title={ruleText(free)}>
                    {look.style === 'ring' ? <Ring fill={text.fill} icon={text.icon} /> : <Fa icon={text.icon} />}
                    <span>
                        <small>{text.label}</small>
                        <b>{text.value}</b>
                    </span>
                </span>
            </div>
        );
    }

    const locked = text.locked && text.renewIn !== null;
    const title = locked
        ? `${look.label} is locked. You can renew again in ${leftText(text.renewIn ?? 0)}. The server runs out in ${text.value}.`
        : text.off
          ? `${look.label} to start the server again.`
          : ruleText(free);

    return (
        <div className={'nx-free-ctl'} data-tone={locked ? 'bad' : text.tone} data-style={look.style} data-off={text.off || undefined} style={vars} title={title}>
            <button
                type={'button'}
                className={'nx-pbtn nx-free-btn'}
                data-tone={locked ? 'bad' : 'renew'}
                data-state={locked ? 'locked' : text.tone}
                disabled={busy || locked}
                onClick={renew}
                aria-label={locked ? `${look.label} again in ${leftText(text.renewIn ?? 0)}` : look.label}
            >
                <span className={'nx-free-btn-main'}>
                    {look.style === 'ring' ? (
                        <Ring fill={locked ? 1 : text.fill} icon={locked ? 'lock' : text.icon} />
                    ) : (
                        <Fa icon={locked ? 'lock' : text.icon} />
                    )}
                    <span>
                        <small>{locked ? `${look.label} in` : text.label}</small>
                        <b>{locked ? leftText(text.renewIn ?? 0) : text.value}</b>
                    </span>
                </span>
                {!locked && (
                    <span className={'nx-free-btn-hover'}>
                        <Fa icon={busy ? 'circle-notch' : text.off ? 'power-off' : 'arrows-rotate'} className={busy ? 'fa-spin' : undefined} />
                        <span>{text.off ? `${look.label} & start` : look.label}</span>
                    </span>
                )}
                {look.style === 'progress' && !text.off && <span className={'nx-free-bar'} aria-hidden><i /></span>}
            </button>
        </div>
    );
}

/**
 * Notice under the server title: a free server has to be renewed every X. Switched off: how to start it again.
 * Renders nothing for normal servers or when the notice is switched off in the Theme Editor.
 */
export function FreeNotice({ id }: { id: string }) {
    const { data: server } = useServerDetails(id);
    const free = server?.free ?? null;
    const text = useFreeText(free);
    const look = freeLook();
    if (!free || !text) return null;
    if (!look.notice && !text.off) return null;
    const tone = text.off ? 'bad' : text.locked ? 'info' : text.tone === 'ok' ? 'info' : text.tone;
    const hib = free.hibernation;
    return (
        <>
        {hib?.on && !text.off && (
            <div className={'nx-free-note nx-free-hib'} data-tone={'info'} role={'status'} data-sleeping={hib.hibernating || undefined}>
                <Fa icon={'moon'} />
                <p>
                    {hib.hibernating ? (
                        <>
                            <b>The server is hibernating</b> because nobody played for {hib.minutes} minute{hib.minutes === 1 ? '' : 's'}. It wakes up by itself when a player joins.
                        </>
                    ) : (
                        <>
                            <b>Hibernation is on.</b> After {hib.minutes} minute{hib.minutes === 1 ? '' : 's'} without players the server hibernates, and the first player who joins wakes it up.
                        </>
                    )}
                </p>
            </div>
        )}
        <div className={'nx-free-note'} data-tone={tone} role={'status'} style={{ '--nx-free-accent': look.accent } as CSSProperties}>
            <Fa icon={text.off ? 'power-off' : 'hourglass-half'} />
            <p>
                {text.off ? (
                    <>
                        <b>This free server was switched off</b> because it was not renewed in time. Press <b>{look.label}</b> to start it again
                        {free.delete_at ? ' before it is deleted' : ''}.
                    </>
                ) : look.noticeText ? (
                    <>{look.noticeText.replace(/\{time\}/g, hoursText(free.renew_minutes))}</>
                ) : (
                    <>
                        <b>This is a free server.</b> It has to be renewed every <b>{hoursText(free.renew_minutes)}</b>, otherwise it is switched off
                        {free.cooldown_minutes > 0 && (
                            <>
                                {' '}
                                ({look.label} can be pressed once every <b>{hoursText(free.cooldown_minutes)}</b>)
                            </>
                        )}
                        .
                    </>
                )}
            </p>
        </div>
        </>
    );
}

/** The "Free" badge for server cards ('' in the Theme Editor = no badge). */
export function FreeBadge() {
    const { badge, accent } = freeLook();
    if (!badge) return null;
    return (
        <em className={'nx-free-badge'} style={{ '--nx-free-accent': accent } as CSSProperties}>
            {badge}
        </em>
    );
}

/** Small chip for the dashboard card and the Free Servers list. */
export function FreeChip({ id, free, compact }: { id: string; free: FreeInfo; compact?: boolean }) {
    const text = useFreeText(free);
    const { busy, renew } = useRenew(id);
    const look = freeLook();
    if (!text) return null;
    const locked = text.locked && text.renewIn !== null;
    return (
        <span
            className={'nx-free-chip' + (compact ? ' is-compact' : '')}
            data-tone={text.tone}
            data-style={look.style}
            style={{ '--nx-free-accent': look.accent, '--nx-free-fill': text.fill } as CSSProperties}
        >
            {look.style === 'ring' ? <Ring fill={text.fill} icon={text.icon} /> : <Fa icon={text.icon} />}
            <span className={'nx-free-chip-text'}>
                {!compact && <small>{text.label}</small>} <b>{text.value}</b>
            </span>
            {text.renew && free.can_renew && (
                <button
                    type={'button'}
                    onClick={renew}
                    disabled={busy || locked}
                    data-locked={locked || undefined}
                    title={locked ? `${look.label} again in ${leftText(text.renewIn ?? 0)}` : text.off ? `${look.label} & start` : look.label}
                >
                    <Fa icon={busy ? 'circle-notch' : locked ? 'lock' : text.off ? 'power-off' : 'arrows-rotate'} className={busy ? 'fa-spin' : undefined} />
                    {locked ? <span>{leftText(text.renewIn ?? 0)}</span> : !compact && <span>{look.label}</span>}
                </button>
            )}
            {look.style === 'progress' && !text.off && <span className={'nx-free-bar'} aria-hidden><i /></span>}
            {free.hibernation?.hibernating && !text.off && (
                <span className={'nx-free-sleep'} title={'Hibernating: wakes up when a player joins'}>
                    <Fa icon={'moon'} />
                    {!compact && 'Hibernating'}
                </span>
            )}
        </span>
    );
}
