/* nxw:NXW-DF8D8908298B */
/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:b5ad038a9e
 */
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { request } from '@/nexora/dashboard/api';
import { useCopy } from '@/nexora/clipboard';
import { queryParams } from '@/nexora/query';

/*
 * 1.8.30 Discord Bot addon: Account -> Overview -> Discord.
 *
 * Link the panel account to Discord (a code for "/link code:" or the button that "/link" sends), switch the
 * watchdog alerts in direct messages, unlink, and add the bot to an own Discord server.
 */

interface BotAccount {
    online: boolean;
    bot: { name: string; avatar: string } | null;
    invite: string;
    alertsAllowed: boolean;
    boardsAllowed: boolean;
    demo: boolean;
    link: { name: string; avatar: string; id: string; via: string; alerts: boolean; since: string; boards: number } | null;
    pending: { name: string; avatar: string } | null;
}

const COMMANDS: [string, string][] = [
    ['/servers', 'your servers with their live status'],
    ['/server', 'status, usage and power buttons'],
    ['/power', 'start, stop, restart or kill'],
    ['/console', 'send a console command'],
    ['/logs', 'the last lines of the console'],
    ['/backups', 'the last backups'],
    ['/statusboard', 'a live status message in your channel'],
    ['/alerts', 'crash alerts as direct messages'],
];

const VIA: Record<string, string> = {
    code: 'Linked with a code',
    button: 'Linked with the /link button',
    social: 'Linked through "Continue with Discord"',
};

const date = (s: string) => {
    const d = s ? new Date(s.replace(' ', 'T')) : null;
    return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
};

export default function DiscordBotCard() {
    const enabled = Boolean(getNexoraConfig().discordBot);
    const queryClient = useQueryClient();
    const [linkToken] = useState(() => {
        const t = queryParams().get('discord_link') || '';
        return /^[A-Za-z0-9]{40}$/.test(t) ? t : '';
    });
    const key = ['nexora', 'discord-bot', linkToken] as const;
    const { data, isLoading } = useQuery({
        queryKey: key,
        queryFn: () => request<BotAccount>('GET', '/nexora/api/account/discord' + (linkToken ? `?link=${linkToken}` : '')),
        enabled,
        staleTime: 20_000,
        retry: 0,
    });
    const [busy, setBusy] = useState<string | null>(null);
    const [code, setCode] = useState<{ code: string; until: number } | null>(null);
    const [left, setLeft] = useState(0);
    const { copied, copy } = useCopy();

    // The link from "/link" opens Account -> Overview: scroll to this card.
    useEffect(() => {
        if (linkToken && data) document.getElementById('nx-discord-bot')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, [linkToken, Boolean(data)]);

    useEffect(() => {
        if (!code) return;
        const tick = () => {
            const s = Math.max(0, Math.round((code.until - Date.now()) / 1000));
            setLeft(s);
            if (s === 0) setCode(null);
        };
        tick();
        const timer = window.setInterval(tick, 1000);
        return () => window.clearInterval(timer);
    }, [code]);

    // While a code is shown, look for the link every few seconds (it is used in Discord).
    useEffect(() => {
        if (!code || data?.link) return;
        const timer = window.setInterval(() => void queryClient.invalidateQueries({ queryKey: key }), 4000);
        return () => window.clearInterval(timer);
    }, [code, Boolean(data?.link)]);

    useEffect(() => {
        if (data?.link && code) {
            setCode(null);
            toast.success(`Linked to ${data.link.name || 'Discord'}.`);
        }
    }, [Boolean(data?.link)]);

    if (!enabled || (!isLoading && !data)) return null;

    const set = (next: BotAccount) => queryClient.setQueryData(key, next);
    const act = <T,>(what: string, run: () => Promise<T>, done: (r: T) => void) => {
        setBusy(what);
        run()
            .then(done)
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setBusy(null));
    };
    const dropToken = () => {
        const q = queryParams();
        q.delete('discord_link');
        const rest = q.toString();
        window.history.replaceState(window.history.state, '', window.location.pathname + (rest ? `?${rest}` : ''));
    };

    const link = data?.link ?? null;
    const minutes = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;

    return (
        <section className={'nx-acc-card nx-dbot'} id={'nx-discord-bot'}>
            <header className={'nx-acc-card-head'}>
                <span className={'nx-acc-card-icon nx-dbot-icon'} aria-hidden>
                    <Fa icon={'discord'} brand />
                </span>
                <div className={'nx-dbot-headtext'}>
                    <h2>Discord bot</h2>
                    <p>Manage your servers from Discord: status, power, console, logs and live status messages.</p>
                </div>
                {data && (
                    <span className={'nx-soc-badge' + (data.online ? ' is-on' : '')} title={data.bot?.name}>
                        <i className={'nx-dbot-dot'} aria-hidden /> {data.online ? 'Bot online' : 'Bot offline'}
                    </span>
                )}
            </header>

            <div className={'nx-acc-card-body nx-dbot-body'}>
                {isLoading && (
                    <p className={'nx-soc-text'}>
                        <Fa icon={'circle-notch'} className={'fa-spin'} /> Loading…
                    </p>
                )}

                {data?.pending && !link && (
                    <div className={'nx-dbot-confirm'}>
                        <div className={'nx-soc-who'}>
                            {data.pending.avatar && <img src={data.pending.avatar} alt={''} referrerPolicy={'no-referrer'} />}
                            <span>
                                <b>{data.pending.name || 'Discord account'}</b>
                                <small>wants to use the bot with your panel account</small>
                            </span>
                        </div>
                        <div className={'nx-dbot-actions'}>
                            <button
                                type={'button'}
                                className={'nx-btn nx-btn-sm'}
                                disabled={busy !== null}
                                onClick={() => {
                                    dropToken();
                                    set({ ...data, pending: null });
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type={'button'}
                                className={'nx-btn nx-btn-sm nx-btn-primary'}
                                disabled={busy !== null}
                                onClick={() =>
                                    act('confirm', () => request<BotAccount>('POST', '/nexora/api/account/discord/confirm', { token: linkToken }), (r) => {
                                        dropToken();
                                        set({ ...r, pending: null });
                                        toast.success('Discord account linked. Go back to Discord and try /servers.');
                                    })
                                }
                            >
                                {busy === 'confirm' ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'link'} />} Link this account
                            </button>
                        </div>
                    </div>
                )}

                {data && link && (
                    <div className={'nx-soc is-linked nx-dbot-linked'} data-provider={'discord'}>
                        <span className={'nx-soc-logo'}>
                            {link.avatar ? <img src={link.avatar} alt={''} referrerPolicy={'no-referrer'} className={'nx-dbot-avatar'} /> : <Fa icon={'discord'} brand style={{ color: '#5865F2', fontSize: 21 }} />}
                        </span>
                        <div className={'nx-soc-body'}>
                            <div className={'nx-soc-title'}>
                                <strong>{link.name || 'Discord account'}</strong>
                                <span className={'nx-soc-badge is-on'}>
                                    <Fa icon={'circle-check'} /> Linked
                                </span>
                            </div>
                            <p className={'nx-soc-meta'}>
                                <span>{VIA[link.via] ?? 'Linked'}</span>
                                {date(link.since) && <span>Since {date(link.since)}</span>}
                                {data.boardsAllowed && link.boards > 0 && (
                                    <span>
                                        {link.boards} status board{link.boards === 1 ? '' : 's'}
                                    </span>
                                )}
                            </p>
                            {data.alertsAllowed && (
                                <label className={'nx-dbot-switch'}>
                                    <button
                                        type={'button'}
                                        className={'nx-switch'}
                                        role={'switch'}
                                        aria-checked={link.alerts}
                                        disabled={busy !== null}
                                        onClick={() =>
                                            act('alerts', () => request<BotAccount>('POST', '/nexora/api/account/discord/alerts', { enabled: !link.alerts }), (r) => {
                                                set(r);
                                                toast.success(r.link?.alerts ? 'Alerts in direct messages are on.' : 'Alerts in direct messages are off.');
                                            })
                                        }
                                    >
                                        <span />
                                    </button>
                                    <span>
                                        <b>Crash alerts in direct messages</b>
                                        <small>When a server crashes, freezes or comes back (Server Watchdog).</small>
                                    </span>
                                </label>
                            )}
                        </div>
                        <div className={'nx-soc-action'}>
                            <button
                                type={'button'}
                                className={'nx-btn nx-btn-sm nx-btn-ghost-danger'}
                                disabled={busy !== null}
                                onClick={() =>
                                    act('unlink', () => request<BotAccount>('POST', '/nexora/api/account/discord/unlink'), (r) => {
                                        set(r);
                                        toast.success('Discord account unlinked.');
                                    })
                                }
                            >
                                {busy === 'unlink' ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'link-slash'} />} Unlink
                            </button>
                        </div>
                    </div>
                )}

                {data && !link && !data.pending && (
                    <div className={'nx-dbot-steps'}>
                        {data.demo ? (
                            <p className={'nx-soc-text'}>The demo account can not be linked to Discord.</p>
                        ) : code ? (
                            <div className={'nx-dbot-code'}>
                                <small>Type this in Discord, in a server with the bot or in a direct message to it:</small>
                                <button type={'button'} className={'nx-dbot-codebox'} onClick={() => copy('code', `/link code:${code.code}`)} title={'Copy'}>
                                    <code>/link code:{code.code}</code>
                                    <Fa icon={copied === 'code' ? 'check' : 'copy'} />
                                </button>
                                <small>
                                    Works for {minutes} · this page notices the link by itself.
                                </small>
                            </div>
                        ) : (
                            <div className={'nx-dbot-start'}>
                                <ol>
                                    <li>Make a link code here.</li>
                                    <li>
                                        Run <code>/link</code> with the code in Discord.
                                    </li>
                                </ol>
                                <button
                                    type={'button'}
                                    className={'nx-btn nx-btn-sm nx-btn-primary'}
                                    disabled={busy !== null}
                                    onClick={() =>
                                        act('code', () => request<{ code: string; expires: number }>('POST', '/nexora/api/account/discord/code'), (r) =>
                                            setCode({ code: r.code, until: Date.now() + r.expires * 1000 }),
                                        )
                                    }
                                >
                                    {busy === 'code' ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'key'} />} Make a link code
                                </button>
                                <p className={'nx-soc-meta'}>Or run /link without a code in Discord and press the button it sends.</p>
                            </div>
                        )}
                    </div>
                )}

                {data && (
                    <div className={'nx-dbot-foot'}>
                        <ul className={'nx-dbot-cmds'}>
                            {COMMANDS.filter(([c]) => (c === '/statusboard' ? data.boardsAllowed : c === '/alerts' ? data.alertsAllowed : true)).map(([c, text]) => (
                                <li key={c}>
                                    <code>{c}</code> <span>{text}</span>
                                </li>
                            ))}
                        </ul>
                        {data.invite && (
                            <a className={'nx-btn nx-btn-sm nx-dbot-invite'} href={data.invite} target={'_blank'} rel={'noopener noreferrer'}>
                                <Fa icon={'plus'} /> Add the bot to your Discord server
                            </a>
                        )}
                    </div>
                )}
            </div>
        </section>
    );
}
