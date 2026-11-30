/* nxw:NXW-DF8D8908298B */
/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:2eb5f18bd5
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { copyText } from '@/nexora/clipboard';
import { getNexoraConfig } from '@/nexora/config';
import { encodePath } from '@/nexora/files/api';
import { Btn, Modal } from '@/nexora/server/ui';
import type { ServerDetails } from '@/nexora/dashboard/api';
import type { ConsoleLine } from '@/nexora/server/useConsoleSocket';
import { acceptEula, bySeverity, compile, deleteShared, getRules, getShared, match, rulesKey, shareLog, sharedKey } from '@/nexora/logdoctor/api';
import type { Finding } from '@/nexora/logdoctor/api';

/*
 * Log Doctor (1.8.29, Theme Editor → Addons → Log Doctor).
 *   useLogDoctor   reads every new console line once and keeps the known problems of the current run
 *   DoctorCard     "Problem found" card above the console: what is wrong, how to fix it, a button that leads there
 *   ShareLogButton console toolbar: the output as a link (secrets are removed on the server)
 */

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

/** Pages a finding can lead to, and whether this server has them. */
function pageAvailable(page: string, server: ServerDetails | undefined): boolean {
    const flags: Record<string, boolean | undefined> = {
        plugins: server?.plugins,
        mods: server?.mods,
        software: server?.software,
        properties: server?.properties,
        artifacts: server?.fivem,
        rust: server?.rust,
        watchdog: server?.watchdog,
    };
    return page in flags ? Boolean(flags[page]) : true;
}

export function useLogDoctor(id: string, lines: ConsoleLine[], state: string, game: string) {
    const cfg = getNexoraConfig().logDoctor;
    const { data } = useQuery({ queryKey: rulesKey, queryFn: getRules, enabled: Boolean(cfg), staleTime: Infinity, gcTime: Infinity, retry: 1 });
    const rules = useMemo(() => (data ? compile(data.rules, game) : []), [data, game]);
    const [findings, setFindings] = useState<Finding[]>([]);
    const [dismissed, setDismissed] = useState<string[]>([]);
    const seen = useRef(0);
    const lastState = useRef(state);

    // A new start of the server is a new run: old problems are cleared.
    useEffect(() => {
        if (state === 'starting' && lastState.current !== 'starting') {
            setFindings([]);
            setDismissed([]);
        }
        lastState.current = state;
    }, [state]);

    useEffect(() => {
        if (!rules.length || !lines.length) return;
        const last = lines[lines.length - 1].id;
        // the console was cleared or the list was trimmed: scan what is new
        if (last < seen.current) seen.current = 0;
        const fresh = lines.filter((l) => l.id > seen.current && (l.kind === 'output' || l.kind === 'daemon'));
        seen.current = last;
        if (!fresh.length) return;
        const found: Finding[] = [];
        for (const l of fresh) {
            const f = match(rules, l.text, l.at);
            if (f) found.push(f);
        }
        if (!found.length) return;
        setFindings((old) => {
            const map = new Map(old.map((f) => [f.id, f]));
            for (const f of found) if (!map.has(f.id)) map.set(f.id, f);
            return [...map.values()].sort(bySeverity).slice(0, 12);
        });
    }, [lines, rules]);

    useEffect(() => {
        seen.current = 0;
        setFindings([]);
    }, [id]);

    const visible = findings.filter((f) => !dismissed.includes(f.id));

    return {
        enabled: Boolean(cfg),
        findings: visible,
        dismiss: (rule: string) => setDismissed((d) => [...d, rule]),
    };
}

export function DoctorCard({
    id,
    server,
    findings,
    dismiss,
    onShare,
}: {
    id: string;
    server: ServerDetails | undefined;
    findings: Finding[];
    dismiss: (rule: string) => void;
    onShare?: () => void;
}) {
    const navigate = useNavigate();
    const cfg = getNexoraConfig().logDoctor;
    const [index, setIndex] = useState(0);
    const [open, setOpen] = useState(true);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState<string[]>([]);
    useEffect(() => {
        if (index >= findings.length) setIndex(Math.max(0, findings.length - 1));
    }, [findings.length, index]);

    if (!cfg || findings.length === 0) return null;
    const f = findings[Math.min(index, findings.length - 1)];
    const can = (p: string) => server?.owner || server?.permissions.includes('*') || server?.permissions.includes(p);
    const action = f.action;

    const go = (to: string, hash?: string) => navigate({ to: to as never, ...(hash ? { hash } : {}) } as never);
    const runEula = async () => {
        setBusy(true);
        try {
            await acceptEula(id);
            setDone((d) => [...d, f.id]);
            toast.success('EULA accepted. Start the server again.');
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    let button = null;
    if (action[0] === 'eula' && cfg.actions && can('file.update')) {
        button = done.includes(f.id) ? (
            <span className={'ld-done'}>
                <Fa icon={'check'} /> Accepted
            </span>
        ) : (
            <Btn icon={'file-signature'} primary busy={busy} onClick={() => void runEula()}>
                Accept the EULA
            </Btn>
        );
    } else if (action[0] === 'page' && pageAvailable(action[1], server)) {
        button = (
            <Btn icon={'arrow-right'} primary onClick={() => go(`/server/${id}/${action[1]}`)}>
                {action[2]}
            </Btn>
        );
    } else if (action[0] === 'files' && can('file.read')) {
        button = (
            <Btn icon={'folder-open'} primary onClick={() => go(`/server/${id}/files`, encodePath(action[1]))}>
                {action[2]}
            </Btn>
        );
    }

    return (
        <section className={'ld-card'} data-sev={f.severity} role={'status'} aria-live={'polite'}>
            <span className={'ld-icon'} aria-hidden>
                <Fa icon={f.severity === 'error' ? 'stethoscope' : f.severity === 'warn' ? 'triangle-exclamation' : 'circle-info'} />
            </span>
            <div className={'ld-body'}>
                <div className={'ld-top'}>
                    <span className={'ld-tag'}>{f.severity === 'error' ? 'Problem found' : f.severity === 'warn' ? 'Warning' : 'Tip'}</span>
                    {findings.length > 1 && (
                        <span className={'ld-pager'}>
                            <button type={'button'} onClick={() => setIndex((i) => (i - 1 + findings.length) % findings.length)} aria-label={'Previous problem'}>
                                <Fa icon={'chevron-left'} />
                            </button>
                            {index + 1} / {findings.length}
                            <button type={'button'} onClick={() => setIndex((i) => (i + 1) % findings.length)} aria-label={'Next problem'}>
                                <Fa icon={'chevron-right'} />
                            </button>
                        </span>
                    )}
                </div>
                <strong className={'ld-title'}>{f.title}</strong>
                <p className={'ld-text'}>{f.text}</p>
                {open && f.fix.length > 0 && (
                    <ol className={'ld-fix'}>
                        {f.fix.map((step) => (
                            <li key={step}>{step}</li>
                        ))}
                    </ol>
                )}
                <code className={'ld-line'} title={f.line}>
                    {f.line}
                </code>
                <div className={'ld-actions'}>
                    {button}
                    {f.fix.length > 0 && (
                        <Btn icon={open ? 'chevron-up' : 'list-ol'} onClick={() => setOpen((v) => !v)}>
                            {open ? 'Hide steps' : 'How to fix'}
                        </Btn>
                    )}
                    {onShare && cfg.share && (
                        <Btn icon={'share-nodes'} onClick={onShare}>
                            Share log
                        </Btn>
                    )}
                </div>
            </div>
            <button type={'button'} className={'ld-close'} onClick={() => dismiss(f.id)} aria-label={'Dismiss'} title={'Dismiss'}>
                <Fa icon={'xmark'} />
            </button>
        </section>
    );
}

/** Console toolbar: Share the output as a link. `open` / `setOpen` let the Doctor card open the same window. */
export function ShareLogModal({ id, lines, onClose }: { id: string; lines: () => string[]; onClose: () => void }) {
    const queryClient = useQueryClient();
    const cfg = getNexoraConfig().logDoctor;
    const list = useQuery({ queryKey: sharedKey(id), queryFn: () => getShared(id), retry: 0 });
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<{ url: string; lines: number; problems: number } | null>(null);
    const count = useMemo(() => lines().length, [lines]);

    const create = async () => {
        setBusy(true);
        try {
            const all = lines();
            const r = await shareLog(id, all.slice(-5000));
            setResult({ url: r.url, lines: r.lines, problems: r.findings.length });
            void queryClient.invalidateQueries({ queryKey: sharedKey(id) });
            void copyText(r.url).catch(() => undefined);
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };
    const remove = async (log: string) => {
        try {
            await deleteShared(id, log);
            void queryClient.invalidateQueries({ queryKey: sharedKey(id) });
            if (result?.url.endsWith(`/${log}`)) setResult(null);
            toast.success('Link deleted.');
        } catch (e) {
            toast.error(errorText(e));
        }
    };

    return (
        <Modal
            title={'Share the console log'}
            text={'Creates a link that anyone can open without an account, for example for support.'}
            onClose={onClose}
            busy={busy}
            footer={
                result ? (
                    <Btn onClick={onClose}>Done</Btn>
                ) : (
                    <>
                        <Btn onClick={onClose} disabled={busy}>
                            Cancel
                        </Btn>
                        <Btn icon={'link'} primary busy={busy} disabled={count === 0} onClick={() => void create()}>
                            Create link
                        </Btn>
                    </>
                )
            }
        >
            {result ? (
                <div className={'ld-share-done'}>
                    <span className={'ld-share-ok'}>
                        <Fa icon={'check'} />
                    </span>
                    <strong>Link created and copied</strong>
                    <p>
                        {result.lines.toLocaleString()} lines{result.problems > 0 ? ` · Log Doctor found ${result.problems} ${result.problems === 1 ? 'problem' : 'problems'}` : ''} · deleted after{' '}
                        {cfg?.days ?? 7} days
                    </p>
                    <div className={'ld-url'}>
                        <input readOnly value={result.url} onFocus={(e) => e.currentTarget.select()} />
                        <Btn icon={'copy'} onClick={() => void copyText(result.url).then(() => toast.success('Link copied.'))} aria-label={'Copy link'} />
                        <a className={'esp-btn'} href={result.url} target={'_blank'} rel={'noopener noreferrer'} aria-label={'Open'}>
                            <Fa icon={'arrow-up-right-from-square'} />
                        </a>
                    </div>
                </div>
            ) : (
                <ul className={'ld-share-points'}>
                    <li>
                        <Fa icon={'terminal'} /> The last {Math.min(count, 5000).toLocaleString()} lines of the console are shared.
                    </li>
                    <li>
                        <Fa icon={'user-shield'} /> IP addresses, e-mail addresses, passwords, tokens, license keys and webhook URLs are replaced with [hidden].
                    </li>
                    <li>
                        <Fa icon={'clock'} /> The link is deleted after {cfg?.days ?? 7} days. You can delete it earlier below.
                    </li>
                </ul>
            )}

            {(list.data?.logs.length ?? 0) > 0 && (
                <div className={'ld-shared'}>
                    <span className={'ld-shared-title'}>Shared from this server</span>
                    {list.data!.logs.map((l) => (
                        <div key={l.id} className={'ld-shared-row'}>
                            <div>
                                <a href={l.url} target={'_blank'} rel={'noopener noreferrer'}>
                                    {l.url.replace(/^https?:\/\//, '')}
                                </a>
                                <small>
                                    {new Date(l.created_at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {l.lines.toLocaleString()} lines ·{' '}
                                    {l.views} {l.views === 1 ? 'view' : 'views'}
                                </small>
                            </div>
                            <Btn icon={'trash-can'} danger onClick={() => void remove(l.id)} aria-label={'Delete link'} title={'Delete link'} />
                        </div>
                    ))}
                </div>
            )}
        </Modal>
    );
}
