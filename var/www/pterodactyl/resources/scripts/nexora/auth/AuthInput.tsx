/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:8bb9d59257
 */
import { useState } from 'react';
import type React from 'react';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { t } from '@/nexora/i18n';

/** The bits of a TanStack Form field API that the input needs. */
interface FieldLike {
    name: string;
    state: { value: unknown; meta: { errors: unknown[]; isTouched: boolean } };
    handleChange: (value: string) => void;
    handleBlur: () => void;
}

interface Props {
    field: FieldLike;
    label: string;
    icon: string;
    type?: 'text' | 'email' | 'password';
    autoComplete?: string;
    disabled?: boolean;
    autoFocus?: boolean;
}

/**
 * 1.8.14: autofocus only on computers. On phones and tablets it opened the keyboard while the page was still
 * loading, so the layout jumped (and iOS zoomed in on the field).
 */
const canAutoFocus = (): boolean => {
    try {
        return typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    } catch {
        return false;
    }
};

export default function AuthInput({ field, label, icon, type = 'text', autoComplete, disabled, autoFocus }: Props) {
    const [visible, setVisible] = useState(false);
    const [caps, setCaps] = useState(false);
    const { auth } = getNexoraConfig();
    const icons = auth.icons !== false;
    // 1.8.7: Caps Lock warning under password fields (Theme Editor -> Sign In Page -> Sign In Helpers).
    const watchCaps = type === 'password' && auth.capslock !== false;
    const checkCaps = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (watchCaps && typeof e.getModifierState === 'function') setCaps(e.getModifierState('CapsLock'));
    };
    const error = field.state.meta.isTouched ? field.state.meta.errors.find(Boolean) : undefined;
    const id = `nx-auth-${field.name}`;

    return (
        <div className={'nx-ai'}>
            <label htmlFor={id} className={'nx-ai-label'}>
                {label}
            </label>
            <div className={'nx-ai-box'} data-error={error ? '' : undefined} data-disabled={disabled ? '' : undefined}>
                {icons && <Fa icon={icon} className={'nx-ai-icon'} />}
                <input
                    id={id}
                    name={field.name}
                    type={type === 'password' && visible ? 'text' : type}
                    value={String(field.state.value ?? '')}
                    onChange={(e) => field.handleChange(e.target.value)}
                    onBlur={() => {
                        setCaps(false);
                        field.handleBlur();
                    }}
                    onKeyDown={checkCaps}
                    onKeyUp={checkCaps}
                    autoComplete={autoComplete}
                    disabled={disabled}
                    autoFocus={autoFocus && canAutoFocus()}
                    // No capitals, autocorrect or spell check in usernames, e-mails and passwords (phones).
                    autoCapitalize={'none'}
                    autoCorrect={'off'}
                    spellCheck={false}
                    inputMode={type === 'email' ? 'email' : undefined}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${id}-error` : undefined}
                />
                {type === 'password' && (
                    <button
                        type={'button'}
                        className={'nx-ai-eye'}
                        onClick={() => setVisible((v) => !v)}
                        aria-label={visible ? t('auth.hide') : t('auth.show')}
                        title={visible ? t('auth.hide') : t('auth.show')}
                        tabIndex={-1}
                    >
                        <Fa icon={visible ? 'eye-slash' : 'eye'} />
                    </button>
                )}
            </div>
            {caps && !error && (
                <p className={'nx-ai-caps'} role={'status'}>
                    <Fa icon={'triangle-exclamation'} /> Caps Lock is on
                </p>
            )}
            {error ? (
                <p className={'nx-ai-error'} id={`${id}-error`}>
                    {String(error)}
                </p>
            ) : null}
        </div>
    );
}
