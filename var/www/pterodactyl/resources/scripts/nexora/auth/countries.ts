/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:7958c19b06
 */
import { LANGUAGES, enabledLanguages, getLang } from '@/nexora/i18n';
import type { Lang } from '@/nexora/i18n';
import { getNexoraConfig } from '@/nexora/config';

/*
 * Countries of the sign up form (1.55.0). Same lists as app/Nexora/Countries.php. The names come
 * from the browser (Intl.DisplayNames) in the visitor's language; flags are in /nexora/flags.
 */

export const COUNTRY_CODES: readonly string[] = [
    'ad', 'ae', 'af', 'ag', 'ai', 'al', 'am', 'ao', 'ar', 'as', 'at', 'au', 'aw', 'ax', 'az', 'ba', 'bb', 'bd', 'be', 'bf',
    'bg', 'bh', 'bi', 'bj', 'bl', 'bm', 'bn', 'bo', 'bq', 'br', 'bs', 'bt', 'bw', 'by', 'bz', 'ca', 'cc', 'cd', 'cf', 'cg',
    'ch', 'ci', 'ck', 'cl', 'cm', 'cn', 'co', 'cr', 'cu', 'cv', 'cw', 'cx', 'cy', 'cz', 'de', 'dj', 'dk', 'dm', 'do', 'dz',
    'ec', 'ee', 'eg', 'eh', 'er', 'es', 'et', 'fi', 'fj', 'fk', 'fm', 'fo', 'fr', 'ga', 'gb', 'gd', 'ge', 'gf', 'gg', 'gh',
    'gi', 'gl', 'gm', 'gn', 'gp', 'gq', 'gr', 'gt', 'gu', 'gw', 'gy', 'hk', 'hn', 'hr', 'ht', 'hu', 'id', 'ie', 'il', 'im',
    'in', 'io', 'iq', 'ir', 'is', 'it', 'je', 'jm', 'jo', 'jp', 'ke', 'kg', 'kh', 'ki', 'km', 'kn', 'kp', 'kr', 'kw', 'ky',
    'kz', 'la', 'lb', 'lc', 'li', 'lk', 'lr', 'ls', 'lt', 'lu', 'lv', 'ly', 'ma', 'mc', 'md', 'me', 'mf', 'mg', 'mh', 'mk',
    'ml', 'mm', 'mn', 'mo', 'mp', 'mq', 'mr', 'ms', 'mt', 'mu', 'mv', 'mw', 'mx', 'my', 'mz', 'na', 'nc', 'ne', 'nf', 'ng',
    'ni', 'nl', 'no', 'np', 'nr', 'nu', 'nz', 'om', 'pa', 'pe', 'pf', 'pg', 'ph', 'pk', 'pl', 'pm', 'pn', 'pr', 'ps', 'pt',
    'pw', 'py', 'qa', 're', 'ro', 'rs', 'ru', 'rw', 'sa', 'sb', 'sc', 'sd', 'se', 'sg', 'sh', 'si', 'sj', 'sk', 'sl', 'sm',
    'sn', 'so', 'sr', 'ss', 'st', 'sv', 'sx', 'sy', 'sz', 'tc', 'td', 'tg', 'th', 'tj', 'tk', 'tl', 'tm', 'tn', 'to', 'tr',
    'tt', 'tv', 'tw', 'tz', 'ua', 'ug', 'us', 'uy', 'uz', 'va', 'vc', 've', 'vg', 'vi', 'vn', 'vu', 'wf', 'ws', 'xk', 'ye',
    'yt', 'za', 'zm', 'zw',
];

/** Country => theme language; countries that are not listed get English. */
const COUNTRY_LANGUAGE: Record<string, Lang> = {
    rs: 'sr', me: 'sr', ba: 'sr', mk: 'sr', hr: 'hr', de: 'de', at: 'de', ch: 'de', li: 'de', lu: 'de',
    es: 'es', mx: 'es', ar: 'es', co: 'es', cl: 'es', pe: 'es', ve: 'es', ec: 'es', gt: 'es', cu: 'es',
    bo: 'es', 'do': 'es', hn: 'es', py: 'es', sv: 'es', ni: 'es', cr: 'es', pa: 'es', uy: 'es', pr: 'es',
    gq: 'es', fr: 'fr', be: 'fr', mc: 'fr', sn: 'fr', ci: 'fr', cm: 'fr', ml: 'fr', bf: 'fr', ne: 'fr',
    td: 'fr', gn: 'fr', bj: 'fr', tg: 'fr', cd: 'fr', cg: 'fr', ga: 'fr', mg: 'fr', ht: 'fr', cf: 'fr',
    dj: 'fr', km: 'fr', nc: 'fr', pf: 'fr', re: 'fr', gp: 'fr', mq: 'fr', gf: 'fr', yt: 'fr', pm: 'fr',
    wf: 'fr', bl: 'fr', mf: 'fr', bi: 'fr', ru: 'ru', by: 'ru', kz: 'ru', kg: 'ru', tj: 'ru', uz: 'ru',
    tm: 'ru', am: 'ru', az: 'ru', ge: 'ru', it: 'it', sm: 'it', va: 'it', pt: 'pt', br: 'pt', ao: 'pt',
    mz: 'pt', cv: 'pt', gw: 'pt', st: 'pt', tl: 'pt', pl: 'pl', tr: 'tr', nl: 'nl', sr: 'nl', aw: 'nl',
    cw: 'nl', sx: 'nl', bq: 'nl', ro: 'ro', md: 'ro', bg: 'bg', ua: 'uk', cz: 'cs', hu: 'hu', cn: 'zh',
    tw: 'zh-tw', hk: 'zh-tw', mo: 'zh-tw', 'in': 'hi', bd: 'bn', pk: 'ur', sa: 'ar', ae: 'ar', eg: 'ar', iq: 'ar',
    jo: 'ar', kw: 'ar', lb: 'ar', ly: 'ar', ma: 'ar', om: 'ar', qa: 'ar', sy: 'ar', tn: 'ar', ye: 'ar',
    bh: 'ar', dz: 'ar', sd: 'ar', ps: 'ar', mr: 'ar', il: 'he', ir: 'fa', af: 'fa', jp: 'ja', kr: 'ko',
    id: 'id', my: 'ms', bn: 'ms', th: 'th', vn: 'vi', ph: 'fil', gr: 'el', cy: 'el', se: 'sv', no: 'no',
    sj: 'no', dk: 'da', gl: 'da', fo: 'da', fi: 'fi', ax: 'sv', sk: 'sk', si: 'sl',
};

const names = new Map<string, Intl.DisplayNames | null>();

/** "Serbia", "Srbija", "Serbien"... in the given (or current) language. */
export function countryName(code: string, lang: string = getLang()): string {
    if (!names.has(lang)) {
        try {
            names.set(lang, new Intl.DisplayNames([lang === 'zh-tw' ? 'zh-Hant' : lang, 'en'], { type: 'region' }));
        } catch {
            names.set(lang, null);
        }
    }
    try {
        return names.get(lang)?.of(code.toUpperCase()) || code.toUpperCase();
    } catch {
        return code.toUpperCase();
    }
}

export const flagUrl = (code: string) => `/nexora/flags/${code}.svg`;

/** The country of the browser's language settings (sr-RS -> rs), when there is one. */
export function guessCountry(): string {
    const list = typeof navigator !== 'undefined' ? [...(navigator.languages || []), navigator.language] : [];
    for (const tag of list) {
        const m = /^[a-z]{2,3}[-_](?:[A-Za-z]{4}[-_])?([A-Za-z]{2})\b/.exec(tag || '');
        const code = m ? m[1].toLowerCase() : '';
        if (code && COUNTRY_CODES.includes(code)) return code;
    }
    return '';
}

/** The theme language a new account from this country starts with (same rules as Countries::language). */
export function countryLanguage(country: string): (typeof LANGUAGES)[number] {
    const enabled = enabledLanguages();
    const want = COUNTRY_LANGUAGE[country] ?? 'en';
    const pick = (code: string) => enabled.find((l) => l.code === code);
    const fallback = getNexoraConfig().topbar?.language ?? 'en';
    return pick(want) ?? (want !== 'en' ? pick('en') : undefined) ?? pick(fallback) ?? enabled[0] ?? LANGUAGES[0];
}
