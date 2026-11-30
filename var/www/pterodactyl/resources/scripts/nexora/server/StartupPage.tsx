/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5516843bb4
 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { can, request } from '@/nexora/dashboard/api';
import { useServerDetails } from '@/nexora/useServer';
import { useCopy } from '@/nexora/clipboard';
import { Bar, Card, Empty, ErrorRow, Skeleton, Toggle, clientApi, errorText } from '@/nexora/server/ui';

interface Variable {
    attributes: { name: string; description: string; env_variable: string; default_value: string; server_value: string | null; is_editable: boolean; rules: string };
}

interface Startup {
    data: Variable[];
    meta?: { startup_command: string; docker_images: Record<string, string>; raw_startup_command: string };
}

/** Startup: /server/<id>/startup */
export default function StartupPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const { data: server } = useServerDetails(id);
    const p = server?.permissions;
    const key = ['nexora', 'startup', id];
    const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: key, queryFn: () => request<Startup>('GET', clientApi(id, '/startup')) });
    const { copied, copy } = useCopy();
    const [image, setImage] = useState<string | null>(null);
    const [imageBusy, setImageBusy] = useState(false);

    const images = data?.meta?.docker_images ?? {};
    const current = image ?? server?.docker_image ?? '';
    const custom = !!data && !!current && !(Object.values(images) as string[]).some((v) => v.toLowerCase() === current.toLowerCase());
    const command = data?.meta?.startup_command ?? '';

    const changeImage = (value: string) => {
        setImageBusy(true);
        request('PUT', clientApi(id, '/settings/docker-image'), { docker_image: value })
            .then(() => {
                setImage(value);
                toast.success('Docker image changed. Restart the server to use it.');
                queryClient.invalidateQueries({ queryKey: ['nexora', 'server', id] });
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setImageBusy(false));
    };

    return (
        <div className={'nx-page'}>
            <div className={'esp-grid2 esp-startup-top'}>
                <Card>
                    <Bar title={'Startup command'} sub={'The command the server runs when it starts. Variables below fill it in.'} />
                    <div className={'esp-body'}>
                        {isLoading ? (
                            <span className={'nx-skel'} style={{ display: 'block', height: 44, marginTop: 14 }} />
                        ) : (
                            <div className={'esp-cmd'}>
                                <code>{command || '—'}</code>
                                {command && (
                                    <button type={'button'} onClick={() => copy('cmd', command)} title={'Copy'}>
                                        <Fa icon={copied === 'cmd' ? 'check' : 'copy'} />
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </Card>
                <Card>
                    <Bar title={'Docker image'} sub={'The runtime the server runs in, e.g. the Java version.'} />
                    <div className={'esp-body'}>
                        <div className={'esp-field'}>
                            {Object.keys(images).length > 1 && !custom && can(p, 'startup.docker-image') ? (
                                <select value={current} disabled={imageBusy} onChange={(e) => changeImage(e.target.value)}>
                                    {(Object.entries(images) as [string, string][]).map(([label, value]) => (
                                        <option key={value} value={value}>
                                            {label}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <input className={'esp-input esp-mono'} readOnly value={current} />
                            )}
                            {custom && <small className={'esp-field-hint'}>Set by an administrator, it cannot be changed here.</small>}
                        </div>
                    </div>
                </Card>
            </div>

            <Card>
                <Bar title={'Variables'} sub={'Changes are saved right away and used the next time the server starts.'} />
                {isLoading && <Skeleton rows={4} />}
                {isError && <ErrorRow error={error} retry={() => refetch()} />}
                {data && data.data.length === 0 && <Empty icon={'sliders'} title={'No variables'} text={'This server has no startup variables to change.'} />}
                {data?.data.map((v) => (
                    <VariableRow
                        key={v.attributes.env_variable}
                        id={id}
                        variable={v}
                        canEdit={can(p, 'startup.update')}
                        onSaved={(cmd) =>
                            queryClient.setQueryData<Startup>(key, (old) =>
                                old ? { ...old, meta: old.meta ? { ...old.meta, startup_command: cmd ?? old.meta.startup_command } : old.meta } : old,
                            )
                        }
                    />
                ))}
            </Card>
        </div>
    );
}

function VariableRow({ id, variable, canEdit, onSaved }: { id: string; variable: Variable; canEdit: boolean; onSaved: (command?: string) => void }) {
    const a = variable.attributes;
    const [saved, setSaved] = useState(a.server_value ?? a.default_value);
    const [value, setValue] = useState(saved);
    const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
    const editable = canEdit && a.is_editable;

    const rules = a.rules.split('|');
    const isSwitch = rules.some((r) => ['boolean', 'in:0,1', 'in:1,0', 'in:true,false', 'in:false,true'].includes(r));
    const stringSwitch = rules.includes('string') || /^(true|false)$/.test(value);
    const options = rules.find((r) => r.startsWith('in:'))?.slice(3).split(',') ?? [];

    const save = (next: string) => {
        if (next === saved || !editable) return;
        setState('saving');
        request<{ attributes: { server_value: string | null }; meta?: { startup_command?: string } }>('PUT', clientApi(id, '/startup/variable'), { key: a.env_variable, value: next })
            .then((r) => {
                const v = r.attributes?.server_value ?? next;
                setSaved(v);
                setValue(v);
                setState('saved');
                onSaved(r.meta?.startup_command);
                setTimeout(() => setState((s) => (s === 'saved' ? 'idle' : s)), 1800);
            })
            .catch((e) => {
                setState('error');
                toast.error(`${a.name}: ${errorText(e)}`);
            });
    };

    let control;
    if (isSwitch) {
        const on = stringSwitch ? value === 'true' : value === '1';
        control = (
            <Toggle
                on={on}
                disabled={!editable}
                label={a.name}
                onChange={(next) => {
                    const v = stringSwitch ? String(next) : next ? '1' : '0';
                    setValue(v);
                    save(v);
                }}
            />
        );
    } else if (options.length > 0) {
        control = (
            <select
                className={'esp-input'}
                value={value}
                disabled={!editable}
                onChange={(e) => {
                    setValue(e.target.value);
                    save(e.target.value);
                }}
            >
                {options.map((o) => (
                    <option key={o} value={o}>
                        {o}
                    </option>
                ))}
            </select>
        );
    } else {
        control = (
            <input
                className={'esp-input'}
                value={value}
                readOnly={!editable}
                placeholder={a.default_value}
                onChange={(e) => setValue(e.target.value)}
                onBlur={() => save(value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
        );
    }

    return (
        <div className={'esp-tr esp-var'}>
            <div className={'esp-cell-main'}>
                <strong>
                    {a.name}
                    {!a.is_editable && <span className={'esp-tag'}>Read only</span>}
                </strong>
                {a.description && <small className={'esp-wrap'}>{a.description}</small>}
                <small className={'esp-mono esp-var-key'}>{a.env_variable}</small>
            </div>
            <div className={'esp-var-control' + (isSwitch ? ' is-switch' : '')}>
                {control}
                <span className={'esp-var-state'} data-state={state}>
                    {state === 'saving' ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : state === 'saved' ? <Fa icon={'check'} /> : state === 'error' ? <Fa icon={'triangle-exclamation'} /> : null}
                </span>
            </div>
        </div>
    );
}
