/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:366a43edb2
 */
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';
import { askConfirm } from '@/nexora/dialog';
import { EggLogo } from '@/nexora/eggs';
import type { EggKind } from '@/nexora/eggs';
import { Bar, Btn, Card, Empty, ErrorRow, Search, Skeleton, errorText } from '@/nexora/server/ui';

interface EggInfo {
    id: number;
    name: string;
    nest: string;
    description: string;
    image: string;
    logo: string;
    kind?: EggKind;
}

interface EggSwitchData {
    current: EggInfo | null;
    targets: EggInfo[];
    can: { switch: boolean };
    mode: 'reinstall' | 'sync';
    keep_vars: boolean;
}

interface SwitchResult {
    ok: boolean;
    reinstalling: boolean;
    kept: number;
    note: string;
    egg: EggInfo;
}

/** Egg Switcher addon (Theme Editor → Addons): /server/<id>/egg-switch */
export default function EggSwitchPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const base = `/nexora/api/servers/${id}/egg-switch`;
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ['nexora', 'eggswitch', id],
        queryFn: () => request<EggSwitchData>('GET', base),
        retry: 0,
    });
    const [q, setQ] = useState('');
    const [busy, setBusy] = useState<number | null>(null);

    const nests = useMemo(() => {
        const needle = q.trim().toLowerCase();
        const groups = new Map<string, EggInfo[]>();
        (data?.targets ?? [])
            .filter((e) => !needle || `${e.name} ${e.nest} ${e.description}`.toLowerCase().includes(needle))
            .forEach((e) => groups.set(e.nest, [...(groups.get(e.nest) ?? []), e]));
        return [...groups.entries()];
    }, [data, q]);

    const choose = async (egg: EggInfo) => {
        if (!data || busy !== null) return;
        const reinstall = data.mode === 'reinstall';
        const ok = await askConfirm({
            title: `Switch to ${egg.name}?`,
            text: reinstall
                ? `The startup command, Docker image and variables are changed to the ones of ${egg.name} and the server is reinstalled. Back up anything important first.`
                : `The startup command, Docker image and variables are changed to the ones of ${egg.name}. Restart the server to use it.`,
            tone: 'warn',
            icon: 'right-left',
            confirm: 'Switch',
        });
        if (!ok) return;
        setBusy(egg.id);
        try {
            const r = await request<SwitchResult>('POST', `${base}/switch`, { egg_id: egg.id });
            if (r.note) toast.warning(r.note);
            else toast.success(r.reinstalling ? `Switched to ${egg.name}. The server is reinstalling.` : `Switched to ${egg.name}.`);
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['nexora', 'eggswitch', id] }),
                queryClient.invalidateQueries({ queryKey: ['nexora', 'server', id] }),
                queryClient.invalidateQueries({ queryKey: ['nexora', 'stats', id] }),
            ]);
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(null);
        }
    };

    return (
        <div className={'nx-page'}>
            <Card>
                <Bar title={'Egg Switcher'} sub={'Change the game of this server without creating a new one.'} />
                <div className={'esp-body'}>
                    {isLoading ? (
                        <Skeleton rows={3} />
                    ) : isError ? (
                        <ErrorRow error={error} retry={() => void refetch()} />
                    ) : (
                        <>
                            {data?.current && (
                                <div className={'nx-egs-current'}>
                                    <span className={'nx-egs-logo'}>
                                        <EggLogo server={data.current} />
                                    </span>
                                    <div>
                                        <small>Current egg</small>
                                        <strong>{data.current.name}</strong>
                                        {data.current.nest && <em>{data.current.nest}</em>}
                                    </div>
                                </div>
                            )}
                            {data && !data.can.switch && (
                                <p className={'nx-egs-note'}>
                                    <Fa icon={'lock'} /> You are not allowed to switch the egg of this server.
                                </p>
                            )}
                            {data && data.targets.length > 0 && (
                                <Search value={q} onChange={setQ} placeholder={'Search eggs...'} />
                            )}
                        </>
                    )}
                </div>
            </Card>

            {data && data.targets.length === 0 && (
                <Empty icon={'right-left'} title={'No other eggs'} text={'The admin has not made another egg available for this server yet.'} />
            )}

            {nests.map(([nest, eggs]) => (
                <section key={nest} className={'nx-egs-group'}>
                    <h3>{nest || 'Eggs'}</h3>
                    <div className={'nx-egs-grid'}>
                        {eggs.map((egg) => (
                            <article key={egg.id} className={'nx-egs-card'}>
                                <span className={'nx-egs-logo'}>
                                    <EggLogo server={egg} />
                                </span>
                                <div className={'nx-egs-main'}>
                                    <strong>{egg.name}</strong>
                                    {egg.description && <p>{egg.description}</p>}
                                </div>
                                <Btn
                                    primary
                                    icon={'right-left'}
                                    busy={busy === egg.id}
                                    disabled={!data?.can.switch || busy !== null}
                                    onClick={() => void choose(egg)}
                                >
                                    Switch
                                </Btn>
                            </article>
                        ))}
                    </div>
                </section>
            ))}
        </div>
    );
}
