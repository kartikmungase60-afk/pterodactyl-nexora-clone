/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:b0303f7cd4
 */
import type { CSSProperties } from 'react';
import Fa from '@/nexora/Fa';

export interface AddressCfg {
    style: 'minimal' | 'classic' | 'modern' | 'compact' | 'aurora' | 'terminal' | 'tile' | 'pill' | 'connect';
    title: string;
    hint: string;
    button: string;
    split: boolean;
    dot: boolean;
    color: string;
    /** Minimal style only: IP text size in px, how the port looks and a monospace IP. */
    size?: number;
    port?: 'accent' | 'badge' | 'plain';
    mono?: boolean;
}

interface Props {
    cfg: AddressCfg;
    host: string;
    port: string;
    address: string;
    state: string;
    label: string;
    copied: string | null;
    copy: (key: string, text: string) => void;
}

/** The server address in the console cards. Six styles, picked in Theme Editor -> Server Pages -> Console. */
export default function ConsoleAddress({ cfg, host, port, address, state, label, copied, copy }: Props) {
    const { style, title, hint, split, dot } = cfg;
    const colorVar = cfg.color ? ({ ['--nx-addr' as string]: cfg.color } as CSSProperties) : undefined;
    const status = dot && label ? (
        <span className={'nx-state nx-con-address-state'} data-state={state}>
            <span className={'nx-dot'} /> {label}
        </span>
    ) : null;
    const all = copied === 'card';
    const shown = split ? host : address;

    // 1.8.17: modern styles - Tile (matches the stat tiles), Pill (one slim line) and Connect (copy IP, port or both).
    if (style === 'tile') {
        return (
            <button type={'button'} className={'nx-con-address nx-addr2'} data-style={'tile'} data-copied={all || undefined} style={colorVar} disabled={!address} onClick={() => copy('card', address)} title={hint || 'Copy the address'}>
                <span className={'nx-addr2-ico'}>
                    <Fa icon={all ? 'check' : 'globe'} />
                </span>
                <span className={'nx-addr2-body'}>
                    <small>
                        {all ? 'Copied to clipboard' : title}
                        {status}
                    </small>
                    <span className={'nx-addr2-val'}>
                        <strong className={'nx-ip'}>{shown || '—'}</strong>
                        {split && port && <em>{port}</em>}
                    </span>
                </span>
                <span className={'nx-addr2-copy'} aria-hidden>
                    <Fa icon={all ? 'check' : 'copy'} />
                </span>
            </button>
        );
    }

    if (style === 'pill') {
        return (
            <button type={'button'} className={'nx-con-address nx-addr2'} data-style={'pill'} data-state={state} data-copied={all || undefined} style={colorVar} disabled={!address} onClick={() => copy('card', address)} title={hint || title}>
                <i className={'nx-addr2-dot'} aria-hidden />
                <strong className={'nx-ip'}>{shown || '—'}</strong>
                {split && port && <em>{port}</em>}
                <span className={'nx-addr2-copy'}>
                    <Fa icon={all ? 'check' : 'copy'} /> <span>{all ? 'Copied' : 'Copy'}</span>
                </span>
            </button>
        );
    }

    if (style === 'connect') {
        return (
            <div className={'nx-con-address nx-addr2'} data-style={'connect'} data-copied={all || undefined} style={colorVar}>
                <div className={'nx-addr2-head'}>
                    <span className={'nx-addr2-ico'}>
                        <Fa icon={'plug'} />
                    </span>
                    <span className={'nx-addr2-body'}>
                        <small>{title}</small>
                        <span className={'nx-addr2-val'}>
                            <strong className={'nx-ip'}>{host || '—'}</strong>
                            {port && <em>{port}</em>}
                        </span>
                    </span>
                    {status}
                </div>
                <div className={'nx-addr2-actions'} role={'group'} aria-label={'Copy'}>
                    <button type={'button'} disabled={!host} onClick={() => copy('ip', host)}>
                        <Fa icon={copied === 'ip' ? 'check' : 'copy'} /> IP
                    </button>
                    {port && (
                        <button type={'button'} onClick={() => copy('port', port)}>
                            <Fa icon={copied === 'port' ? 'check' : 'copy'} /> Port
                        </button>
                    )}
                    <button type={'button'} className={'is-main'} disabled={!address} onClick={() => copy('card', address)}>
                        <Fa icon={all ? 'check' : 'link'} /> {all ? 'Copied' : cfg.button}
                    </button>
                </div>
                {hint && <p className={'nx-addr2-hint'}>{hint}</p>}
            </div>
        );
    }

    if (style === 'minimal') {
        const vars = { ...(colorVar ?? {}), ['--nx-addr-size' as string]: `${cfg.size ?? 14}px` } as CSSProperties;
        return (
            <div
                className={'nx-con-address'}
                data-style={'minimal'}
                data-port={cfg.port ?? 'accent'}
                data-mono={cfg.mono === false ? 'off' : undefined}
                data-copied={all || undefined}
                style={vars}
            >
                <button type={'button'} className={'nx-con-address-row'} disabled={!address} onClick={() => address && copy('card', address)} title={hint || 'Copy the address'}>
                    <small>
                        {all ? 'Copied to clipboard' : title}
                        {status}
                    </small>
                    <span className={'nx-con-address-val'}>
                        <strong className={'nx-ip'}>{shown || '—'}</strong>
                        {split && port && <em>:{port}</em>}
                        <Fa icon={all ? 'check' : 'copy'} className={'nx-con-address-end'} />
                    </span>
                </button>
            </div>
        );
    }

    if (style === 'classic') {
        return (
            <button
                type={'button'}
                className={'nx-con-address'}
                data-style={'classic'}
                data-copied={all || undefined}
                style={colorVar}
                onClick={() => address && copy('card', address)}
                disabled={!address}
            >
                <span className={'nx-con-address-top'}>
                    <Fa icon={all ? 'check' : 'link'} /> {all ? 'Copied to clipboard' : title}
                    {status}
                </span>
                <strong className={'nx-ip'}>{address || '—'}</strong>
                {hint && <small>{hint}</small>}
            </button>
        );
    }

    if (style === 'compact') {
        return (
            <button
                type={'button'}
                className={'nx-con-address'}
                data-style={'compact'}
                data-copied={all || undefined}
                style={colorVar}
                onClick={() => address && copy('card', address)}
                disabled={!address}
                title={hint || undefined}
            >
                <span className={'nx-con-address-ico'}>
                    <Fa icon={'plug'} />
                </span>
                <span className={'nx-con-address-line'}>
                    <small>
                        {all ? 'Copied to clipboard' : title}
                        {status}
                    </small>
                    <span>
                        <strong className={'nx-ip'}>{(split ? host : address) || '—'}</strong>
                        {split && port && <em>:{port}</em>}
                    </span>
                </span>
                <Fa icon={all ? 'check' : 'copy'} className={'nx-con-address-end'} />
            </button>
        );
    }

    if (style === 'aurora') {
        return (
            <div className={'nx-con-address'} data-style={'aurora'} data-copied={all || undefined} style={colorVar}>
                <span className={'nx-con-address-glow'} aria-hidden />
                <div className={'nx-con-address-head'}>
                    <span className={'nx-con-address-title'}>
                        <b>{title}</b>
                        {hint && <small>{hint}</small>}
                    </span>
                    {status}
                </div>
                <button type={'button'} className={'nx-con-address-big'} disabled={!address} onClick={() => copy('card', address)} title={'Copy the address'}>
                    <strong className={'nx-ip'}>{shown || '—'}</strong>
                    {split && port && <em>:{port}</em>}
                </button>
                <button type={'button'} className={'nx-con-address-copy'} disabled={!address} onClick={() => copy('card', address)}>
                    <Fa icon={all ? 'check' : 'copy'} /> {all ? 'Copied to clipboard' : cfg.button}
                </button>
            </div>
        );
    }

    if (style === 'terminal') {
        return (
            <div className={'nx-con-address'} data-style={'terminal'} data-copied={all || undefined} style={colorVar}>
                <div className={'nx-con-address-bar'}>
                    <span className={'nx-con-address-dots'}>
                        <i />
                        <i />
                        <i />
                    </span>
                    <span className={'nx-con-address-bar-title'}>{title}</span>
                    {status}
                </div>
                <button type={'button'} className={'nx-con-address-cmd'} disabled={!address} onClick={() => copy('card', address)} title={'Copy the address'}>
                    <span className={'nx-con-address-prompt'}>$</span>
                    <span>connect</span>
                    <strong className={'nx-ip'}>{shown || '—'}</strong>
                    {split && port && <em>:{port}</em>}
                    <i className={'nx-con-address-caret'} />
                </button>
                <div className={'nx-con-address-foot'}>
                    <span>{hint}</span>
                    <button type={'button'} disabled={!address} onClick={() => copy('card', address)}>
                        <Fa icon={all ? 'check' : 'copy'} /> {all ? 'Copied' : cfg.button}
                    </button>
                </div>
            </div>
        );
    }

    // modern
    return (
        <div className={'nx-con-address'} data-style={'modern'} data-copied={all || undefined} style={colorVar}>
            <div className={'nx-con-address-head'}>
                <span className={'nx-con-address-ico'}>
                    <Fa icon={'plug'} />
                </span>
                <span className={'nx-con-address-title'}>
                    <b>{title}</b>
                    {hint && <small>{hint}</small>}
                </span>
                {status}
            </div>
            <div className={'nx-con-address-cells'}>
                {split ? (
                    <>
                        <button type={'button'} className={'nx-con-address-cell'} disabled={!host} onClick={() => copy('ip', host)} title={'Copy the IP address'}>
                            <small>{copied === 'ip' ? 'Copied' : 'IP address'}</small>
                            <strong className={'nx-ip'}>{host || '—'}</strong>
                        </button>
                        {port && (
                            <button type={'button'} className={'nx-con-address-cell is-port'} onClick={() => copy('port', port)} title={'Copy the port'}>
                                <small>{copied === 'port' ? 'Copied' : 'Port'}</small>
                                <strong>{port}</strong>
                            </button>
                        )}
                    </>
                ) : (
                    <button type={'button'} className={'nx-con-address-cell'} disabled={!address} onClick={() => copy('card', address)} title={'Copy the address'}>
                        <small>{all ? 'Copied' : 'Address'}</small>
                        <strong className={'nx-ip'}>{address || '—'}</strong>
                    </button>
                )}
            </div>
            <button type={'button'} className={'nx-con-address-copy'} disabled={!address} onClick={() => copy('card', address)}>
                <Fa icon={all ? 'check' : 'copy'} /> {all ? 'Copied to clipboard' : cfg.button}
            </button>
        </div>
    );
}
