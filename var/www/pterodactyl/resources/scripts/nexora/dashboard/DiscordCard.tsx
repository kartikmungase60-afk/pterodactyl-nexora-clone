/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:6acaf55407
 */
import { useQuery } from '@tanstack/react-query';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';

/** Discord server widget in the dashboard side box, looking like Discord's own widget (Theme Editor -> Dashboard -> Side Box). */

interface Widget {
    error?: 'not_configured' | 'unreachable' | 'disabled';
    name?: string;
    invite?: string;
    online?: number;
    members?: { name: string; status: 'online' | 'idle' | 'dnd'; avatar: string; game: string }[];
}

interface Cfg {
    id: string;
    invite: string;
    title: string;
    mode: 'native' | 'official';
    theme: 'dark' | 'light';
    height: number;
    avatars: boolean;
    game: boolean;
}

const STATUS: Record<string, string> = { online: '#23a55a', idle: '#f0b232', dnd: '#f23f43' };

export default function DiscordCard({ cfg }: { cfg: Cfg }) {
    const official = cfg.mode === 'official';
    const { data, isLoading, isError } = useQuery({
        queryKey: ['nexora', 'dash-discord', cfg.id],
        queryFn: () => request<Widget>('GET', '/nexora/api/discord-widget'),
        staleTime: 60_000,
        refetchInterval: 120_000,
        retry: 1,
        enabled: !official,
    });

    if (official) {
        return (
            <iframe
                className={'nx-dcw-frame'}
                title={'Discord'}
                src={`https://discord.com/widget?id=${encodeURIComponent(cfg.id)}&theme=${cfg.theme}`}
                height={cfg.height}
                style={{ height: cfg.height }}
                sandbox={'allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts'}
                loading={'lazy'}
            />
        );
    }

    const members = data?.members ?? [];
    const invite = cfg.invite || data?.invite || '';
    const title = cfg.title || data?.name || '';
    const online = data?.online ?? members.length;
    const failed = isError || data?.error === 'unreachable' || data?.error === 'not_configured';

    return (
        <section className={'nx-dcw'} data-theme={cfg.theme} style={{ height: cfg.height }} aria-label={title || 'Discord'}>
            <header className={'nx-dcw-head'}>
                <span className={'nx-dcw-brand'}>
                    <Fa icon={'discord'} brand />
                    <b>Discord</b>
                </span>
                <span className={'nx-dcw-count'}>
                    <b>{data && !data.error ? online : '–'}</b> Members Online
                </span>
            </header>

            <div className={'nx-dcw-body'}>
                {title && <h3 className={'nx-dcw-title'}>{title}</h3>}
                <p className={'nx-dcw-label'}>Members Online</p>

                {isLoading && (
                    <ul className={'nx-dcw-list'}>
                        {Array.from({ length: 8 }).map((_, i) => (
                            <li key={i}>
                                <span className={'nx-dcw-ava nx-skel'} />
                                <span className={'nx-skel'} style={{ width: `${40 + ((i * 17) % 40)}%` }} />
                            </li>
                        ))}
                    </ul>
                )}
                {failed && !isLoading && <p className={'nx-dcw-empty'}>The Discord widget could not be loaded right now.</p>}
                {data?.error === 'disabled' && (
                    <p className={'nx-dcw-empty'}>The widget is switched off. In Discord: Server Settings → Widget → Enable Server Widget.</p>
                )}
                {data && !data.error && members.length === 0 && <p className={'nx-dcw-empty'}>Nobody is online right now.</p>}

                {members.length > 0 && (
                    <ul className={'nx-dcw-list'}>
                        {members.map((m, i) => (
                            <li key={`${m.name}-${i}`} style={{ ['--tone' as string]: STATUS[m.status] ?? STATUS.online }}>
                                {cfg.avatars && (
                                    <span className={'nx-dcw-ava'}>
                                        {m.avatar ? <img src={m.avatar} alt={''} loading={'lazy'} referrerPolicy={'no-referrer'} /> : <Fa icon={'user'} />}
                                        <i />
                                    </span>
                                )}
                                <span className={'nx-dcw-name'} title={m.name}>
                                    {m.name}
                                </span>
                                {cfg.game && m.game && <small title={m.game}>{m.game}</small>}
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <footer className={'nx-dcw-foot'}>
                <span>Hangout with people who get it</span>
                {invite ? (
                    <a href={invite} target={'_blank'} rel={'noreferrer noopener'}>
                        Join Discord
                    </a>
                ) : (
                    <a href={'https://discord.com'} target={'_blank'} rel={'noreferrer noopener'}>
                        Discord
                    </a>
                )}
            </footer>
        </section>
    );
}
