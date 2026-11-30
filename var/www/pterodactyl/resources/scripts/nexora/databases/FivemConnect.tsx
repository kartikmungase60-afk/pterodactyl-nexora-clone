/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:3fca8e3738
 */
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { xsrfToken } from '@/nexora/dashboard/api';
import { listFiles } from '@/nexora/files/api';
import { Btn, errorText } from '@/nexora/server/ui';

/*
 * Databases page, FiveM / RedM servers: "Connect to FiveM".
 * Finds server.cfg (also the one txAdmin made under txData/<profile>/) and writes
 *   set mysql_connection_string "mysql://user:pass@host:port/db?charset=utf8mb4"
 * into it, before the first ensure / start line so the convar is set before oxmysql starts.
 * It reads and writes through the panel's client file API, with the user's own permissions.
 */

const files = (id: string) => `/api/client/servers/${encodeURIComponent(id)}/files`;
const LINE = /^[ \t]*set[ \t]+mysql_connection_string[ \t]+.*$/m;
const ENSURE_SQL = /^[ \t]*(ensure|start)[ \t]+(oxmysql|mysql-async|ghmattimysql)\b/im;

async function readText(id: string, path: string): Promise<string> {
    const r = await fetch(`${files(id)}/contents?file=${encodeURIComponent(path)}`, {
        credentials: 'same-origin',
        headers: { Accept: 'text/plain, application/json', 'X-Requested-With': 'XMLHttpRequest' },
    });
    if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        throw new Error(data?.errors?.[0]?.detail || `Could not read ${path} (${r.status}).`);
    }
    return r.text();
}

async function writeText(id: string, path: string, text: string): Promise<void> {
    const r = await fetch(`${files(id)}/write?file=${encodeURIComponent(path)}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'text/plain', Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': xsrfToken() },
        body: text,
    });
    if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        throw new Error(data?.errors?.[0]?.detail || `Could not save ${path} (${r.status}).`);
    }
}

/** server.cfg in the root, in server-data/ and in every txAdmin profile under txData/. */
async function findConfigs(id: string): Promise<string[]> {
    const found: string[] = [];
    const root = await listFiles(id, '/');
    const has = (list: { name: string; is_file: boolean }[], name: string) => list.some((f) => f.is_file && f.name === name);
    const dirs = (list: { name: string; is_file: boolean }[]) => list.filter((f) => !f.is_file).map((f) => f.name);
    if (has(root, 'server.cfg')) found.push('/server.cfg');
    for (const dir of ['server-data', 'resources']) {
        if (dirs(root).includes(dir)) {
            const inner = await listFiles(id, `/${dir}`).catch(() => []);
            if (has(inner, 'server.cfg')) found.push(`/${dir}/server.cfg`);
        }
    }
    if (dirs(root).includes('txData')) {
        const profiles = dirs(await listFiles(id, '/txData').catch(() => [])).slice(0, 10);
        for (const profile of profiles) {
            const inner = await listFiles(id, `/txData/${profile}`).catch(() => []);
            if (has(inner, 'server.cfg')) found.push(`/txData/${profile}/server.cfg`);
        }
    }
    return found;
}

/** The new file: the line replaced, or put before the first ensure / start (else at the end). */
export function withConnection(cfg: string, line: string): string {
    if (LINE.test(cfg)) return cfg.replace(LINE, line);
    const lines = cfg.split('\n');
    const at = lines.findIndex((l) => /^[ \t]*(ensure|start)[ \t]+/i.test(l));
    const block = ['# Database (Nexora: Databases → Connect to FiveM)', line, ''];
    if (at === -1) return cfg.replace(/\s*$/, '') + '\n\n' + block.join('\n');
    lines.splice(at, 0, ...block);
    return lines.join('\n');
}

export default function FivemConnect({ serverId, line, dbName }: { serverId: string; line: string; dbName: string }) {
    const [paths, setPaths] = useState<string[] | null>(null);
    const [path, setPath] = useState('');
    const [custom, setCustom] = useState('');
    const [content, setContent] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        let gone = false;
        findConfigs(serverId)
            .then((list) => {
                if (gone) return;
                setPaths(list);
                setPath(list[0] ?? '');
            })
            .catch((e) => !gone && (setPaths([]), setError(errorText(e))));
        return () => {
            gone = true;
        };
    }, [serverId]);

    const target = path === 'custom' ? custom.trim() : path;

    useEffect(() => {
        setContent(null);
        if (!target || !/\.cfg$/i.test(target)) return;
        let gone = false;
        readText(serverId, target)
            .then((t) => !gone && setContent(t))
            .catch(() => !gone && setContent(''));
        return () => {
            gone = true;
        };
    }, [serverId, target]);

    const current = content?.match(LINE)?.[0]?.trim() ?? '';
    const connected = current === line.trim();
    const usesOther = current !== '' && !connected;
    const sqlStarted = content ? ENSURE_SQL.test(content) : false;

    const connect = () => {
        if (!target) return;
        setBusy(true);
        setError('');
        readText(serverId, target)
            .catch(() => '')
            .then((cfg) => {
                const next = withConnection(cfg, line);
                return writeText(serverId, target, next).then(() => setContent(next));
            })
            .then(() => toast.success(`server.cfg now uses ${dbName}. Restart the server (or "restart oxmysql") to connect.`))
            .catch((e) => setError(errorText(e)))
            .finally(() => setBusy(false));
    };

    return (
        <div className={'nx-fx'} data-state={connected ? 'ok' : undefined}>
            <div className={'nx-fx-head'}>
                <span className={'nx-fx-ico'}>
                    <Fa icon={'car-side'} />
                </span>
                <div>
                    <strong>Connect to FiveM</strong>
                    <p>Writes the database into server.cfg as mysql_connection_string, read by oxmysql, mysql-async and ghmattimysql.</p>
                </div>
                {connected && (
                    <span className={'nx-fx-badge'}>
                        <Fa icon={'circle-check'} /> Connected
                    </span>
                )}
            </div>

            <div className={'nx-fx-row'}>
                {paths === null ? (
                    <span className={'nx-fx-muted'}>
                        <Fa icon={'circle-notch'} className={'fa-spin'} /> Looking for server.cfg…
                    </span>
                ) : (
                    <>
                        <select className={'esp-input esp-mono'} value={path} onChange={(e) => setPath(e.target.value)} aria-label={'server.cfg file'}>
                            {paths.map((p) => (
                                <option key={p} value={p}>
                                    {p}
                                </option>
                            ))}
                            <option value={'custom'}>Other file…</option>
                        </select>
                        {path === 'custom' && (
                            <input className={'esp-input esp-mono'} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={'/txData/MyServer/server.cfg'} />
                        )}
                        <Btn primary icon={connected ? 'rotate' : 'plug'} busy={busy} disabled={!target || !/\.cfg$/i.test(target)} onClick={connect}>
                            {connected ? 'Write again' : usesOther ? 'Replace connection' : 'Connect'}
                        </Btn>
                    </>
                )}
            </div>

            {paths !== null && paths.length === 0 && path !== 'custom' && (
                <p className={'nx-fx-note is-warn'}>
                    <Fa icon={'triangle-exclamation'} /> No server.cfg found. Start the server once (txAdmin creates it), or pick "Other file…".
                </p>
            )}
            {usesOther && (
                <p className={'nx-fx-note is-warn'}>
                    <Fa icon={'circle-info'} /> This server.cfg already has another mysql_connection_string; Connect replaces it.
                </p>
            )}
            {content !== null && content !== '' && !sqlStarted && (
                <p className={'nx-fx-note'}>
                    <Fa icon={'lightbulb'} /> No <code>ensure oxmysql</code> in this file yet. Add the oxmysql resource and ensure it before your framework (ESX, QBCore).
                </p>
            )}
            {error && (
                <p className={'nx-fx-note is-bad'}>
                    <Fa icon={'circle-xmark'} /> {error}
                </p>
            )}
        </div>
    );
}
