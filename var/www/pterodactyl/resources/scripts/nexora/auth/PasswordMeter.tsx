/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:430733b0bf
 */
import Fa from '@/nexora/Fa';
import { t } from '@/nexora/i18n';
import { passwordChecks, passwordScore } from '@/nexora/auth/passwordStrength';

/** Translation keys of the five levels: very weak, weak, fair, good, strong. */
export const STRENGTH_KEYS = ['auth.pw0', 'auth.pw1', 'auth.pw2', 'auth.pw3', 'auth.pw4'] as const;

interface Props {
    password: string;
    /** Username, email, names: a password that contains them is weaker. */
    hints: string[];
    /** Minimum score the panel accepts (Theme Editor -> Sign In Page -> Minimum Password Strength). */
    minimum: number;
}

/**
 * Strength meter under the sign up password (1.55.0): four bars filling up in red, orange, yellow
 * and green, the level in words, what is still missing, and the level the panel needs.
 */
export default function PasswordMeter({ password, hints, minimum }: Props) {
    const score = passwordScore(password, hints);
    const checks = passwordChecks(password);
    const empty = password === '';
    const enough = !empty && score >= minimum && checks.length;
    const need = minimum > 0 ? t('auth.pwNeed', { level: t(STRENGTH_KEYS[minimum] ?? 'auth.pw3') }) : t('auth.pwLen');

    const rules: { ok: boolean; key: 'auth.pwLen' | 'auth.pwCase' | 'auth.pwNum' | 'auth.pwSym' }[] = [
        { ok: checks.length, key: 'auth.pwLen' },
        { ok: checks.cases, key: 'auth.pwCase' },
        { ok: checks.number, key: 'auth.pwNum' },
        { ok: checks.symbol, key: 'auth.pwSym' },
    ];

    return (
        <div className={'nx-pw'} data-score={empty ? undefined : score} data-ok={enough ? '' : undefined} aria-live={'polite'}>
            <div className={'nx-pw-head'}>
                <div className={'nx-pw-bars'} aria-hidden>
                    {[1, 2, 3, 4].map((n) => (
                        <span key={n} data-on={!empty && (score >= n || (n === 1 && score === 0)) ? '' : undefined} />
                    ))}
                </div>
                <span className={'nx-pw-label'}>
                    {empty ? need : t(STRENGTH_KEYS[score] ?? 'auth.pw0')}
                    {enough && <Fa icon={'shield-halved'} className={'nx-pw-shield'} />}
                </span>
            </div>
            <ul className={'nx-pw-rules'}>
                {rules.map((r) => (
                    <li key={r.key} data-ok={r.ok ? '' : undefined}>
                        <Fa icon={r.ok ? 'circle-check' : 'circle'} />
                        {t(r.key)}
                    </li>
                ))}
            </ul>
            {!empty && !enough && <p className={'nx-pw-need'}>{need}</p>}
        </div>
    );
}
