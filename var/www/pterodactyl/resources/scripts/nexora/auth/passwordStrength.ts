/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d7e441c3d3
 */
/*
 * Password strength of the sign up form (1.55.0): 0 very weak, 1 weak, 2 fair, 3 good, 4 strong.
 * Exactly the same rules as app/Nexora/PasswordStrength.php, so the meter and the server agree.
 */

const COMMON = new Set([
    'password', 'passw0rd', 'qwerty', 'qwertyuiop', 'asdfgh', 'asdfghjkl', 'zxcvbnm', 'letmein', 'welcome', 'admin', 'administrator',
    'iloveyou', 'monkey', 'dragon', 'football', 'baseball', 'master', 'shadow', 'sunshine', 'princess', 'superman', 'batman',
    'trustno1', 'hello', 'freedom', 'whatever', 'starwars', 'minecraft', 'pokemon', 'secret', 'changeme', 'default', 'login',
    'abc123', 'abcdef', 'abcdefgh', '123456', '1234567', '12345678', '123456789', '1234567890', '987654321', '111111', '000000',
    '11111111', '00000000', '123123', '112233', '121212', '654321', 'qazwsx', '1q2w3e4r', '1q2w3e4r5t', 'zaq12wsx', 'lozinka', 'sifra',
    'passwort', 'contrasena', 'motdepasse', 'pterodactyl', 'server', 'gameserver',
]);

const RUNS = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export interface StrengthChecks {
    length: boolean;
    cases: boolean;
    number: boolean;
    symbol: boolean;
}

export function passwordChecks(password: string): StrengthChecks {
    return {
        length: [...password].length >= 8,
        cases: /[a-z]/.test(password) && /[A-Z]/.test(password),
        number: /[0-9]/.test(password),
        symbol: /[^a-zA-Z0-9]/.test(password),
    };
}

function hasRun(lower: string): boolean {
    for (let i = 0; i + 4 <= lower.length; i++) {
        const part = lower.slice(i, i + 4);
        if (RUNS.some((run) => run.includes(part) || run.split('').reverse().join('').includes(part))) return true;
    }
    return false;
}

/** @param hints username, email, names: using them makes the password weaker */
export function passwordScore(password: string, hints: string[] = []): number {
    if (password === '') return 0;
    const lower = password.toLowerCase();
    const core = lower.replace(/^[^a-z]+|[^a-z]+$/g, '');
    if (COMMON.has(lower) || (core !== '' && COMMON.has(core))) return 0;

    const chars = [...password];
    const len = chars.length;
    let points = (len >= 8 ? 1 : 0) + (len >= 12 ? 1 : 0) + (len >= 16 ? 1 : 0);

    const c = passwordChecks(password);
    const classes = (/[a-z]/.test(password) ? 1 : 0) + (/[A-Z]/.test(password) ? 1 : 0) + (c.number ? 1 : 0) + (c.symbol ? 1 : 0);
    points += (classes >= 2 ? 1 : 0) + (classes >= 3 ? 1 : 0) + (classes >= 4 ? 1 : 0);

    // Few different characters ("aaaaaaaa1!") or the same one three times in a row ("ZZZ").
    if (new Set(chars).size * 3 < len || /(.)\1\1/u.test(password)) points--;
    if (hasRun(lower)) points--;
    if (hints.some((h) => {
        const hint = h.trim().toLowerCase();
        return [...hint].length >= 3 && lower.includes(hint);
    })) points--;

    const score = points <= 1 ? 0 : Math.min(4, points - 1);
    return len < 8 ? Math.min(score, 1) : score;
}
