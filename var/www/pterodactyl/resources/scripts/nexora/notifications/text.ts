/* nxw:NXW-DF8D8908298B */
/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:285be4714b
 */
import { getLang, t } from '@/nexora/i18n';
import type { Notice } from '@/nexora/notifications/api';

type Words = Record<string, [string, string]>;

/** Notification texts in other languages: [title, text] per type, with {values}. English is stored with the notification. */
const WORDS: Record<string, Words> = {
    sr: {
        welcome: ['Dobrodošao na {brand}, {name}!', 'Tvoj nalog je spreman. Napravi ili naruči server, a sve o nalogu nađeš pod Nalog.'],
        server_created: ['{server} je napravljen', 'Novi server se instalira. Biće spreman za trenutak – stići će ti obaveštenje.'],
        server_installed: ['{server} je spreman', 'Instalacija je završena. Otvori server da ga pokreneš i podesiš.'],
        server_suspended: ['{server} je suspendovan', 'Server ne može da se pokrene dok je suspendovan. Javi se podršci ako misliš da je greška.'],
        server_unsuspended: ['{server} je ponovo aktivan', 'Suspenzija je skinuta. Možeš ponovo da pokreneš server.'],
        added_to_server: ['Dodat si na {server}', 'Sada imaš pristup ovom serveru sa dozvolama koje ti je dao vlasnik.'],
        removed_from_server: ['Uklonjen si sa {server}', 'Više nemaš pristup ovom serveru.'],
        billing_invoice: ['Nova faktura {invoice}', '{service}: {amount}, rok plaćanja {due_date}.'],
        billing_reminder: ['Faktura {invoice} dospeva sutra', '{service}: {amount}. Plati na vreme da server radi bez prekida.'],
        billing_paid: ['Uplata primljena – {invoice}', 'Primili smo {amount}. Hvala!'],
        billing_ready: ['{server} se instalira', 'Tvoja porudžbina je plaćena, server je napravljen i upravo se instalira.'],
        billing_suspended: ['{service} je suspendovan', 'Faktura nije plaćena. Plati je i server se odmah vraća; u suprotnom biva obrisan za {days} dana.'],
        billing_terminated: ['{service} je ugašen', 'Usluga je završena. Novi server možeš da naručiš bilo kad.'],
        free_expiring: ['Obnovi {server}', 'Besplatni server ističe za oko {minutes} minuta. Klikni Renew da radi dalje.'],
        free_suspended: ['{server} je suspendovan', 'Besplatni server je suspendovan ({reason}). Obnovi ga da ga vratiš.'],
        free_daily: ['{server} će biti obrisan {delete_in}', 'Server je i dalje suspendovan. Obnovi ga da sačuvaš fajlove.'],
        free_deleted: ['{server} je obrisan', 'Besplatni server nije obnovljen i obrisan je. Novi možeš da napraviš bilo kad.'],
        forum_reply: ['{author} je odgovorio na „{thread}”', '{excerpt}'],
        ticket_answered: ['Podrška je odgovorila na tvoj tiket', '#{ticket} {subject}'],
        ticket_closed: ['Tvoj tiket je zatvoren', '#{ticket} {subject}'],
        ticket_new: ['Novi tiket od {author}', '#{ticket} {subject}'],
        ticket_reply: ['{author} je odgovorio na tiket', '#{ticket} {subject}'],
    },
    hr: {
        welcome: ['Dobro došli na {brand}, {name}!', 'Vaš račun je spreman. Izradite ili naručite poslužitelj.'],
        server_created: ['{server} je izrađen', 'Novi poslužitelj se instalira. Bit će spreman za trenutak.'],
        server_installed: ['{server} je spreman', 'Instalacija je završena. Otvorite poslužitelj i pokrenite ga.'],
        server_suspended: ['{server} je suspendiran', 'Poslužitelj se ne može pokrenuti dok je suspendiran. Javite se podršci ako mislite da je pogreška.'],
        server_unsuspended: ['{server} je ponovno aktivan', 'Suspenzija je uklonjena. Možete ponovno pokrenuti poslužitelj.'],
        billing_invoice: ['Novi račun {invoice}', '{service}: {amount}, dospijeće {due_date}.'],
        billing_paid: ['Uplata primljena – {invoice}', 'Primili smo {amount}. Hvala!'],
        billing_suspended: ['{service} je suspendiran', 'Račun nije plaćen. Platite ga i poslužitelj se odmah vraća.'],
        ticket_answered: ['Podrška je odgovorila na vaš tiket', '#{ticket} {subject}'],
        ticket_closed: ['Vaš tiket je zatvoren', '#{ticket} {subject}'],
    },
    de: {
        welcome: ['Willkommen bei {brand}, {name}!', 'Dein Konto ist bereit. Erstelle oder bestelle einen Server.'],
        server_created: ['{server} wurde erstellt', 'Dein neuer Server wird installiert und ist gleich bereit.'],
        server_installed: ['{server} ist bereit', 'Die Installation ist fertig. Öffne den Server, um ihn zu starten.'],
        server_suspended: ['{server} wurde gesperrt', 'Der Server kann nicht gestartet werden, solange er gesperrt ist. Wende dich an den Support, wenn das ein Fehler ist.'],
        server_unsuspended: ['{server} ist wieder aktiv', 'Die Sperre wurde aufgehoben. Du kannst den Server wieder starten.'],
        billing_invoice: ['Neue Rechnung {invoice}', '{service}: {amount}, fällig am {due_date}.'],
        billing_paid: ['Zahlung erhalten – {invoice}', 'Wir haben {amount} erhalten. Danke!'],
        billing_suspended: ['{service} wurde gesperrt', 'Die Rechnung wurde nicht bezahlt. Nach der Zahlung läuft der Server sofort wieder.'],
        ticket_answered: ['Der Support hat geantwortet', '#{ticket} {subject}'],
        ticket_closed: ['Dein Ticket wurde geschlossen', '#{ticket} {subject}'],
    },
};

const fill = (text: string, vars: Record<string, string>) => text.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);

/**
 * Title and text of a notification in the user's language. They are stored as written (the Mail Templates
 * of the admin, or English); when the user's language has its own words for the type, those are used,
 * filled with the notification's values. A value that is missing keeps the stored text.
 */
export function noticeText(n: Notice): { title: string; body: string } {
    const words = WORDS[getLang()]?.[n.type];
    if (!words) return { title: n.title, body: n.body };
    const vars = Object.fromEntries(Object.entries(n.data ?? {}).map(([k, v]) => [k, v === null ? '' : String(v)]));
    const title = fill(words[0], vars);
    const body = fill(words[1], vars);
    if (/\{\w+\}/.test(title + body)) return { title: n.title, body: n.body };
    return { title, body };
}

/** "just now", "5 min ago", "yesterday", or the date. */
export function timeAgo(iso: string): string {
    const at = new Date(iso).getTime();
    if (!Number.isFinite(at)) return '';
    const s = Math.round((Date.now() - at) / 1000);
    if (s < 45) return t('ntf.justNow');
    const lang = getLang() === 'zh-tw' ? 'zh-Hant' : getLang();
    try {
        const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto', style: 'short' });
        if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
        if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
        if (s < 7 * 86400) return rtf.format(-Math.round(s / 86400), 'day');
    } catch {
        // Old browser: the date below.
    }
    return new Date(at).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: s > 300 * 86400 ? 'numeric' : undefined });
}

/** "Today", "Yesterday" or the day, for the groups on the page. */
export function dayLabel(iso: string): string {
    const d = new Date(iso);
    const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((start(new Date()) - start(d)) / 86400000);
    if (diff <= 0) return t('ntf.today');
    if (diff === 1) return t('ntf.yesterday');
    const lang = getLang() === 'zh-tw' ? 'zh-Hant' : getLang();
    return d.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' });
}
