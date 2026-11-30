/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e8232b5d97
 */
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useAccountApiKeys, useCreateAccountApiKey, useDeleteAccountApiKey } from '@/api/account/api-keys/queries';
import Fa from '@/nexora/Fa';
import { useCopy } from '@/nexora/clipboard';
import { askConfirm } from '@/nexora/dialog';
import { t, useLang } from '@/nexora/i18n';

export const when = (date?: string | null) => (date ? new Date(date).toLocaleString() : '');

/** "5m ago", "3d ago", "2mo ago". */
export function ago(date?: string | null): string {
    if (!date) return '';
    const s = (Date.now() - new Date(date).getTime()) / 1000;
    if (!Number.isFinite(s)) return '';
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
    if (s < 86400 * 365) return `${Math.floor(s / 86400 / 30)}mo ago`;
    return `${Math.floor(s / 86400 / 365)}y ago`;
}

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}(\/(3[0-2]|[12]?\d))?$/;
const IPV6 = /^[0-9a-f:]+(\/(12[0-8]|1[01]\d|\d?\d))?$/i;
const isIp = (v: string) => IPV4.test(v) || (v.includes(':') && IPV6.test(v));

/** Coloured tile per key, picked from its name so it stays the same. */
export function hue(text: string): number {
    let h = 0;
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
    return h;
}

export function Stat({ icon, label, value }: { icon: string; label: string; value: string | number }) {
    return (
        <div className={'nx-acs'}>
            <span className={'nx-acs-icon'}>
                <Fa icon={icon} />
            </span>
            <div>
                <strong>{value}</strong>
                <small>{label}</small>
            </div>
        </div>
    );
}

function SecretModal({ secret, onClose }: { secret: string; onClose: () => void }) {
    const { copied, copy } = useCopy();
    const [shown, setShown] = useState(false);
    useEffect(() => {
        const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    }, [onClose]);
    return (
        <div className={'nx-modal-wrap nx-dlg-wrap'}>
            <div className={'nx-modal nx-dlg nx-secret'} role={'dialog'} aria-modal={'true'} aria-label={t('acc.secretTitle')}>
                <div className={'nx-dlg-head'}>
                    <span className={'nx-dlg-icon'} style={{ ['--t' as string]: 'var(--nx-ok)' }}>
                        <Fa icon={'key'} />
                    </span>
                    <div className={'nx-dlg-text'}>
                        <strong>{t('acc.secretTitle')}</strong>
                        <p>{t('acc.secretText')}</p>
                    </div>
                </div>
                <div className={'nx-secret-box'}>
                    <code className={shown ? '' : 'is-blur'}>{secret}</code>
                    <button type={'button'} className={'nx-icon-btn'} onClick={() => setShown((v) => !v)} title={shown ? 'Hide' : 'Show'}>
                        <Fa icon={shown ? 'eye-slash' : 'eye'} />
                    </button>
                </div>
                <div className={'nx-secret-use'}>
                    <small>{t('acc.useHeader')}</small>
                    <code>Authorization: Bearer {shown ? secret : secret.slice(0, 12) + '••••••••'}</code>
                </div>
                <div className={'nx-dlg-foot'}>
                    <button type={'button'} className={'nx-btn'} onClick={() => copy('secret', secret)}>
                        <Fa icon={copied === 'secret' ? 'check' : 'copy'} /> {t('acc.copyKey')}
                    </button>
                    <button type={'button'} className={'nx-btn nx-btn-primary'} onClick={onClose}>
                        {t('acc.saved')}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default function ApiKeysPage() {
    useLang();
    const { data, isLoading, isError, refetch } = useAccountApiKeys();
    const create = useCreateAccountApiKey();
    const { mutate: deleteKey } = useDeleteAccountApiKey();
    const { copied, copy } = useCopy();
    const keys = data?.data ?? [];

    const [desc, setDesc] = useState('');
    const [ips, setIps] = useState('');
    const [touched, setTouched] = useState(false);
    const [secret, setSecret] = useState('');
    const [q, setQ] = useState('');

    const ipList = ips
        .split(/[\n,]+/)
        .map((v) => v.trim())
        .filter(Boolean);
    const badIp = ipList.find((v) => !isIp(v));
    const descOk = desc.trim().length >= 4;
    const canSubmit = descOk && !badIp && !create.isPending;

    const submit = (e: FormEvent) => {
        e.preventDefault();
        setTouched(true);
        if (!canSubmit) return;
        create.mutate(
            { body: { description: desc.trim(), allowed_ips: ipList } },
            {
                onSuccess: (created) => {
                    setDesc('');
                    setIps('');
                    setTouched(false);
                    setSecret(`${created.attributes.identifier}${created.meta?.secret_token ?? ''}`);
                },
            },
        );
    };

    const remove = async (identifier: string, name: string) => {
        const ok = await askConfirm({
            title: t('acc.deleteKeyQ', { name: name || identifier }),
            text: t('acc.deleteKeyText') + ' ' + identifier,
            tone: 'danger',
            icon: 'key',
            confirm: t('acc.delete'),
        });
        if (ok) deleteKey({ path: { identifier } });
    };

    const stats = useMemo(() => {
        const month = Date.now() - 30 * 86400_000;
        return {
            active: keys.filter((k) => k.attributes.last_used_at && new Date(k.attributes.last_used_at).getTime() > month).length,
            locked: keys.filter((k) => (k.attributes.allowed_ips ?? []).length > 0).length,
        };
    }, [keys]);

    const shown = keys.filter((k) => {
        if (!q.trim()) return true;
        const n = q.trim().toLowerCase();
        return (k.attributes.description || '').toLowerCase().includes(n) || k.attributes.identifier.toLowerCase().includes(n);
    });

    return (
        <div className={'nx-page nx-acc nx-acx'}>
            <div className={'nx-acs-row'}>
                <Stat icon={'key'} label={t('acc.statKeys')} value={isLoading ? '–' : keys.length} />
                <Stat icon={'bolt'} label={t('acc.statActive')} value={isLoading ? '–' : stats.active} />
                <Stat icon={'shield-halved'} label={t('acc.statLocked')} value={isLoading ? '–' : stats.locked} />
            </div>

            <div className={'nx-acx-grid'}>
                <form className={'nx-acx-card nx-acx-form'} onSubmit={submit} noValidate>
                    <header className={'nx-acx-head'}>
                        <span className={'nx-acx-head-icon'}>
                            <Fa icon={'plus'} />
                        </span>
                        <div>
                            <h2>{t('acc.newKey')}</h2>
                            <p>{t('acc.newKeyText')}</p>
                        </div>
                    </header>

                    <label className={'nx-fld' + (touched && !descOk ? ' is-bad' : '')}>
                        <span className={'nx-fld-label'}>
                            {t('acc.desc')}
                            <small>{desc.length}/500</small>
                        </span>
                        <span className={'nx-fld-input'}>
                            <Fa icon={'tag'} />
                            <input value={desc} maxLength={500} placeholder={t('acc.descHint')} onChange={(e) => setDesc(e.target.value)} onBlur={() => desc && setTouched(true)} />
                        </span>
                        {touched && !descOk && <em>{t('acc.descShort')}</em>}
                    </label>

                    <label className={'nx-fld' + (badIp ? ' is-bad' : '')}>
                        <span className={'nx-fld-label'}>
                            {t('acc.ips')} <i>{t('acc.optional')}</i>
                        </span>
                        <textarea
                            className={'nx-fld-area'}
                            rows={4}
                            value={ips}
                            placeholder={'203.0.113.10\n10.0.0.0/24'}
                            spellCheck={false}
                            onChange={(e) => setIps(e.target.value)}
                        />
                        {badIp ? <em>{t('acc.ipsBad', { ip: badIp })}</em> : <small>{t('acc.ipsHint')}</small>}
                        {ipList.length > 0 && !badIp && (
                            <span className={'nx-fld-chips'}>
                                {ipList.map((ip) => (
                                    <span key={ip}>
                                        <Fa icon={'location-dot'} /> {ip}
                                    </span>
                                ))}
                            </span>
                        )}
                    </label>

                    <button type={'submit'} className={'nx-btn nx-btn-primary nx-acx-submit'} disabled={create.isPending || !!badIp}>
                        {create.isPending ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'key'} />} {t('acc.create')}
                    </button>
                </form>

                <section className={'nx-acx-card nx-acx-list'}>
                    <header className={'nx-acx-head'}>
                        <span className={'nx-acx-head-icon'}>
                            <Fa icon={'list'} />
                        </span>
                        <div>
                            <h2>{t('acc.yourKeys')}</h2>
                            <p>{keys.length ? t('acc.count', { n: keys.length }) : t('acc.noKeysShort')}</p>
                        </div>
                        {keys.length > 4 && (
                            <label className={'nx-acx-search'}>
                                <Fa icon={'magnifying-glass'} />
                                <input type={'search'} value={q} placeholder={t('acc.search')} onChange={(e) => setQ(e.target.value)} />
                            </label>
                        )}
                    </header>

                    <div className={'nx-acx-items'}>
                        {isLoading && [0, 1].map((i) => <div key={i} className={'nx-acx-item is-skeleton'}><span className={'nx-skel'} /></div>)}
                        {isError && (
                            <p className={'nx-plg-msg is-error'}>
                                {t('dash.loadError')}{' '}
                                <button type={'button'} className={'nx-link-btn'} onClick={() => refetch()}>
                                    {t('dash.retry')}
                                </button>
                            </p>
                        )}
                        {data && keys.length === 0 && (
                            <div className={'nx-acx-empty'}>
                                <span>
                                    <Fa icon={'key'} />
                                </span>
                                <strong>{t('acc.noKeys')}</strong>
                                <p>{t('acc.noKeysText')}</p>
                            </div>
                        )}
                        {keys.length > 0 && shown.length === 0 && <p className={'nx-plg-msg'}>{t('acc.noMatch', { q })}</p>}
                        {shown.map((key) => {
                            const a = key.attributes;
                            const allowed = a.allowed_ips ?? [];
                            const name = a.description || a.identifier;
                            return (
                                <article key={a.identifier} className={'nx-acx-item'} style={{ ['--h' as string]: hue(name) }}>
                                    <span className={'nx-acx-tile'} aria-hidden>
                                        {name.slice(0, 1).toUpperCase()}
                                    </span>
                                    <div className={'nx-acx-main'}>
                                        <div className={'nx-acx-title'}>
                                            <strong>{name}</strong>
                                            <button type={'button'} className={'nx-acx-code'} onClick={() => copy(a.identifier, a.identifier)} title={t('acc.copy')}>
                                                <code>{a.identifier}</code>
                                                <Fa icon={copied === a.identifier ? 'check' : 'copy'} />
                                            </button>
                                        </div>
                                        <div className={'nx-acx-meta'}>
                                            <span className={allowed.length ? 'is-locked' : ''} title={allowed.join('\n') || undefined}>
                                                <Fa icon={allowed.length ? 'shield-halved' : 'globe'} />
                                                {allowed.length === 0 ? t('acc.anyIp') : allowed.length === 1 ? allowed[0] : t('acc.ipCount', { n: allowed.length })}
                                            </span>
                                            <span className={a.last_used_at ? 'is-live' : ''} title={when(a.last_used_at) || undefined}>
                                                <Fa icon={'bolt'} />
                                                {a.last_used_at ? t('acc.lastUsed', { date: ago(a.last_used_at) }) : t('acc.neverUsed')}
                                            </span>
                                            {a.created_at && (
                                                <span title={when(a.created_at)}>
                                                    <Fa icon={'calendar'} />
                                                    {t('acc.created', { date: new Date(a.created_at).toLocaleDateString() })}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <button type={'button'} className={'nx-acx-del'} onClick={() => void remove(a.identifier, a.description)} title={t('acc.delete')} aria-label={`${t('acc.delete')} ${name}`}>
                                        <Fa icon={'trash-can'} />
                                    </button>
                                </article>
                            );
                        })}
                    </div>
                </section>
            </div>

            {secret && <SecretModal secret={secret} onClose={() => setSecret('')} />}
        </div>
    );
}
