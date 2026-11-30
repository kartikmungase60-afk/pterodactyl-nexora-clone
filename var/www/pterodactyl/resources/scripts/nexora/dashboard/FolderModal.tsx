/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:163a6bab95
 */
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import Fa from '@/nexora/Fa';
import { t } from '@/nexora/i18n';

export const FOLDER_COLORS = [
    '#4a63ff', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef', '#ec4899', '#ef4444', '#f97316',
    '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9', '#64748b',
];

export const FOLDER_ICONS = [
    'folder', 'server', 'gamepad', 'cube', 'cubes', 'crown', 'star', 'heart', 'fire', 'bolt', 'rocket', 'shield-halved',
    'gem', 'flask', 'code', 'globe', 'users', 'briefcase', 'trophy', 'dragon', 'ghost', 'leaf', 'snowflake', 'moon',
    'music', 'car', 'skull', 'hammer', 'wand-magic-sparkles', 'box-archive', 'flag', 'house',
];

/** Style for a folder tile / section: its colour, or the theme colour. */
export const folderVars = (color?: string): CSSProperties => ({ ['--fc' as string]: color || 'var(--primary)' });

export interface FolderLook {
    name: string;
    color: string;
    icon: string;
}

export default function FolderModal({
    initial,
    editing,
    onSave,
    onClose,
}: {
    initial?: Partial<FolderLook>;
    editing: boolean;
    onSave: (look: FolderLook) => Promise<unknown> | void;
    onClose: () => void;
}) {
    const [name, setName] = useState(initial?.name ?? '');
    const [color, setColor] = useState(initial?.color ?? '');
    const [icon, setIcon] = useState(initial?.icon || 'folder');
    const [busy, setBusy] = useState(false);
    const colorInput = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const key = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    }, [busy, onClose]);

    const custom = color !== '' && !FOLDER_COLORS.includes(color);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!name.trim() || busy) return;
        setBusy(true);
        Promise.resolve(onSave({ name: name.trim(), color, icon: icon === 'folder' ? '' : icon })).finally(() => setBusy(false));
    };

    return (
        <div className={'nx-modal-wrap nx-dlg-wrap'} onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
            <form className={'nx-modal nx-fm'} role={'dialog'} aria-modal={'true'} aria-label={editing ? t('dash.editFolder') : t('dash.newFolder')} onSubmit={submit} style={folderVars(color)}>
                <div className={'nx-fm-hero'}>
                    <span className={'nx-fm-tile'}>
                        <Fa icon={icon} />
                    </span>
                    <div className={'nx-fm-hero-text'}>
                        <small>{editing ? t('dash.editFolder') : t('dash.newFolder')}</small>
                        <strong>{name.trim() || t('dash.folderName')}</strong>
                    </div>
                    <button type={'button'} className={'nx-icon-btn'} onClick={onClose} aria-label={'Close'} disabled={busy}>
                        <Fa icon={'xmark'} />
                    </button>
                </div>

                <label className={'nx-fld nx-fm-sec'}>
                    <span className={'nx-fld-label'}>
                        {t('dash.folderNameLabel')}
                        <small>{name.length}/48</small>
                    </span>
                    <span className={'nx-fld-input'}>
                        <Fa icon={'pen'} />
                        <input autoFocus maxLength={48} value={name} placeholder={t('dash.folderName')} onChange={(e) => setName(e.target.value)} />
                    </span>
                </label>

                <div className={'nx-fm-sec'}>
                    <span className={'nx-fld-label'}>{t('dash.folderColor')}</span>
                    <div className={'nx-fm-colors'} role={'radiogroup'}>
                        <button type={'button'} role={'radio'} aria-checked={color === ''} className={'nx-fm-color is-theme' + (color === '' ? ' is-on' : '')} onClick={() => setColor('')} title={t('dash.themeColor')}>
                            <Fa icon={'palette'} />
                        </button>
                        {FOLDER_COLORS.map((c) => (
                            <button
                                key={c}
                                type={'button'}
                                role={'radio'}
                                aria-checked={color === c}
                                className={'nx-fm-color' + (color === c ? ' is-on' : '')}
                                style={{ background: c }}
                                onClick={() => setColor(c)}
                                title={c}
                            />
                        ))}
                        <button
                            type={'button'}
                            className={'nx-fm-color is-custom' + (custom ? ' is-on' : '')}
                            style={custom ? { background: color } : undefined}
                            onClick={() => colorInput.current?.click()}
                            title={t('dash.customColor')}
                        >
                            {!custom && <Fa icon={'eye-dropper'} />}
                        </button>
                        <input ref={colorInput} type={'color'} className={'nx-fm-picker'} value={color || '#4a63ff'} onChange={(e) => setColor(e.target.value.toLowerCase())} tabIndex={-1} aria-hidden />
                    </div>
                </div>

                <div className={'nx-fm-sec'}>
                    <span className={'nx-fld-label'}>{t('dash.folderIcon')}</span>
                    <div className={'nx-fm-icons'} role={'radiogroup'}>
                        {FOLDER_ICONS.map((i) => (
                            <button key={i} type={'button'} role={'radio'} aria-checked={icon === i} className={'nx-fm-icon' + (icon === i ? ' is-on' : '')} onClick={() => setIcon(i)} title={i}>
                                <Fa icon={i} />
                            </button>
                        ))}
                    </div>
                </div>

                <div className={'nx-dlg-foot'}>
                    <button type={'button'} className={'nx-btn'} onClick={onClose} disabled={busy}>
                        {t('dash.cancel')}
                    </button>
                    <button type={'submit'} className={'nx-btn nx-btn-primary'} disabled={!name.trim() || busy}>
                        {busy ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={editing ? 'check' : 'folder-plus'} />}
                        {editing ? t('dash.save') : t('dash.create')}
                    </button>
                </div>
            </form>
        </div>
    );
}
