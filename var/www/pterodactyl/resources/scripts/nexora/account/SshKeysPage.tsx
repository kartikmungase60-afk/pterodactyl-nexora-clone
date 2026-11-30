/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d9c458e6f1
 */
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useCreateSSHKey, useDeleteSSHKey, useSSHKeys } from '@/api/account/ssh-keys/queries';
import Fa from '@/nexora/Fa';
import { useCopy } from '@/nexora/clipboard';
import { askConfirm } from '@/nexora/dialog';
import { t, useLang } from '@/nexora/i18n';
import { Stat, ago, hue, when } from '@/nexora/account/ApiKeysPage';

const TYPES: Record<string, string> = {
    'ssh-ed25519': 'ED25519',
    'ssh-rsa': 'RSA',
    'ecdsa-sha2-nistp256': 'ECDSA',
    'ecdsa-sha2-nistp384': 'ECDSA',
    'ecdsa-sha2-nistp521': 'ECDSA',
    'sk-ssh-ed25519@openssh.com': 'ED25519-SK',
    'sk-ecdsa-sha2-nistp256@openssh.com': 'ECDSA-SK',
};

/** Reads "type base64 comment" from a pasted public key. */
function parseKey(text: string): { type: string; label: string; comment: string } | null {
    const parts = text.trim().split(/\s+/);
    if (parts.length < 2 || !TYPES[parts[0]] || !/^[A-Za-z0-9+/]+=*$/.test(parts[1]) || parts[1].length < 40) return null;
    return { type: parts[0], label: TYPES[parts[0]], comment: parts.slice(2).join(' ') };
}

const typeOf = (publicKey?: string) => (publicKey ? TYPES[publicKey.trim().split(/\s+/)[0]] ?? '' : '');

const GEN = 'ssh-keygen -t ed25519 -C "my-laptop"';

export default function SshKeysPage() {
    useLang();
    const { data, isLoading, isError, refetch } = useSSHKeys();
    const create = useCreateSSHKey();
    const { mutate: deleteKey } = useDeleteSSHKey();
    const { copied, copy } = useCopy();
    const keys = data?.data ?? [];

    const [name, setName] = useState('');
    const [pub, setPub] = useState('');
    const [touched, setTouched] = useState(false);
    const [q, setQ] = useState('');

    const parsed = useMemo(() => parseKey(pub), [pub]);
    const isPrivate = /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(pub);
    const keyBad = pub.trim() !== '' && !parsed;
    const finalName = name.trim() || parsed?.comment || '';
    const canSubmit = !!parsed && finalName !== '' && !create.isPending;

    const submit = (e: FormEvent) => {
        e.preventDefault();
        setTouched(true);
        if (!canSubmit) return;
        create.mutate(
            { body: { name: finalName.slice(0, 191), public_key: pub.trim() } },
            {
                onSuccess: () => {
                    setName('');
                    setPub('');
                    setTouched(false);
                },
            },
        );
    };

    const remove = async (keyName: string, fingerprint: string) => {
        const ok = await askConfirm({
            title: t('acc.deleteSshQ', { name: keyName }),
            text: t('acc.deleteSshText'),
            tone: 'danger',
            icon: 'fingerprint',
            confirm: t('acc.delete'),
        });
        if (ok) deleteKey({ body: { fingerprint } });
    };

    const newest = keys.reduce<string>((m, k) => (k.attributes.created_at > m ? k.attributes.created_at : m), '');
    const shown = keys.filter((k) => !q.trim() || k.attributes.name.toLowerCase().includes(q.trim().toLowerCase()));

    return (
        <div className={'nx-page nx-acc nx-acx'}>
            <div className={'nx-acs-row'}>
                <Stat icon={'fingerprint'} label={t('acc.statSsh')} value={isLoading ? '–' : keys.length} />
                <Stat icon={'shield-halved'} label={'ED25519'} value={isLoading ? '–' : keys.filter((k) => typeOf(k.attributes.public_key).startsWith('ED25519')).length} />
                <Stat icon={'clock'} label={t('acc.statNewest')} value={isLoading ? '–' : newest ? ago(newest) : '—'} />
            </div>

            <div className={'nx-acx-grid'}>
                <form className={'nx-acx-card nx-acx-form'} onSubmit={submit} noValidate>
                    <header className={'nx-acx-head'}>
                        <span className={'nx-acx-head-icon'}>
                            <Fa icon={'plus'} />
                        </span>
                        <div>
                            <h2>{t('acc.addSsh')}</h2>
                            <p>{t('acc.addSshText')}</p>
                        </div>
                    </header>

                    <label className={'nx-fld' + (isPrivate || (touched && !parsed) || keyBad ? ' is-bad' : '')}>
                        <span className={'nx-fld-label'}>
                            {t('acc.sshKey')}
                            {parsed && (
                                <b className={'nx-fld-ok'}>
                                    <Fa icon={'circle-check'} /> {t('acc.sshDetected', { type: parsed.label })}
                                </b>
                            )}
                        </span>
                        <textarea
                            className={'nx-fld-area is-code'}
                            rows={5}
                            value={pub}
                            spellCheck={false}
                            placeholder={'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI… you@computer'}
                            onChange={(e) => setPub(e.target.value)}
                        />
                        {isPrivate ? <em>{t('acc.sshPrivate')}</em> : keyBad ? <em>{t('acc.sshInvalid')}</em> : <small>{t('acc.sshKeyHint')}</small>}
                    </label>

                    <label className={'nx-fld' + (touched && parsed && !finalName ? ' is-bad' : '')}>
                        <span className={'nx-fld-label'}>{t('acc.sshName')}</span>
                        <span className={'nx-fld-input'}>
                            <Fa icon={'tag'} />
                            <input value={name} maxLength={191} placeholder={parsed?.comment || t('acc.sshNameHint')} onChange={(e) => setName(e.target.value)} />
                        </span>
                    </label>

                    <button type={'submit'} className={'nx-btn nx-btn-primary nx-acx-submit'} disabled={create.isPending || isPrivate}>
                        {create.isPending ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'plus'} />} {t('acc.sshSave')}
                    </button>

                    <div className={'nx-acx-tip'}>
                        <small>{t('acc.sshGen')}</small>
                        <button type={'button'} onClick={() => copy('gen', GEN)} title={t('acc.copy')}>
                            <code>{GEN}</code>
                            <Fa icon={copied === 'gen' ? 'check' : 'copy'} />
                        </button>
                    </div>
                </form>

                <section className={'nx-acx-card nx-acx-list'}>
                    <header className={'nx-acx-head'}>
                        <span className={'nx-acx-head-icon'}>
                            <Fa icon={'fingerprint'} />
                        </span>
                        <div>
                            <h2>{t('acc.yourSsh')}</h2>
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
                                    <Fa icon={'terminal'} />
                                </span>
                                <strong>{t('acc.noSsh')}</strong>
                                <p>{t('acc.noSshText')}</p>
                            </div>
                        )}
                        {keys.length > 0 && shown.length === 0 && <p className={'nx-plg-msg'}>{t('acc.noMatch', { q })}</p>}
                        {shown.map((key) => {
                            const a = key.attributes;
                            const fp = `SHA256:${a.fingerprint}`;
                            const type = typeOf(a.public_key);
                            return (
                                <article key={a.fingerprint} className={'nx-acx-item'} style={{ ['--h' as string]: hue(a.name) }}>
                                    <span className={'nx-acx-tile'} aria-hidden>
                                        <Fa icon={'fingerprint'} />
                                    </span>
                                    <div className={'nx-acx-main'}>
                                        <div className={'nx-acx-title'}>
                                            <strong>{a.name}</strong>
                                            {type && <span className={'nx-acx-type'}>{type}</span>}
                                        </div>
                                        <button type={'button'} className={'nx-acx-code is-wide'} onClick={() => copy(a.fingerprint, fp)} title={t('acc.copy')}>
                                            <code>{fp}</code>
                                            <Fa icon={copied === a.fingerprint ? 'check' : 'copy'} />
                                        </button>
                                        {a.created_at && (
                                            <div className={'nx-acx-meta'}>
                                                <span title={when(a.created_at)}>
                                                    <Fa icon={'calendar'} />
                                                    {t('acc.created', { date: new Date(a.created_at).toLocaleDateString() })}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                    <button type={'button'} className={'nx-acx-del'} onClick={() => void remove(a.name, a.fingerprint)} title={t('acc.delete')} aria-label={`${t('acc.delete')} ${a.name}`}>
                                        <Fa icon={'trash-can'} />
                                    </button>
                                </article>
                            );
                        })}
                    </div>
                </section>
            </div>
        </div>
    );
}
