<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:92e41ad762
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * Nexora AI: every setting of the theme (1.72.0).
 *
 * Finds the setting a sentence is about ("turn off the language switcher", "isključi registraciju",
 * "promeni naslov dobrodošlice na "Zdravo"", "console font size 15", "Tickets an") among all ~780 settings
 * of the Theme Editor and its addons, and works out the new value. Words of other languages are first
 * translated to the English words the settings are named with. When two settings fit equally well, it
 * asks back instead of guessing.
 *
 * Never: API keys and other secrets, uploads, eggs pickers and the editor's own bookkeeping.
 */
final class ThemeAiFields
{
    private const TYPES = ['toggle', 'color', 'range', 'select', 'choice', 'text', 'textarea'];

    private const NEVER = ['custom_css', 'custom_presets', 'look_preset', 'preset'];

    /** English words that say nothing about WHICH setting. */
    private const STOP = ['the', 'a', 'an', 'to', 'of', 'on', 'off', 'in', 'for', 'and', 'or', 'with', 'is', 'it', 'be', 'set', 'turn', 'make', 'change', 'put',
        'please', 'my', 'me', 'i', 'you', 'can', 'could', 'want', 'should', 'would', 'this', 'that', 'at', 'by', 'from', 'as', 'all', 'enable', 'disable', 'show', 'hide',
        'activate', 'deactivate', 'switch', 'use', 'new', 'value', 'option', 'setting', 'settings', 'so', 'do', 'not', 'no', 'yes', 'also', 'too', 'more', 'less',
        'bigger', 'smaller', 'higher', 'lower', 'some', 'into', 'then', 'now', 'just', 'only', 'very', 'bit', 'little'];

    /**
     * Words of other languages → the English words of the setting labels. Normalized (no accents, Latin);
     * a key ending in * matches the start of a word.
     */
    private const DICT = [
        // Serbian / Croatian / Bosnian
        'registracij*' => 'sign up register', 'registrovanj*' => 'sign up', 'prijav*' => 'sign in login', 'odjav*' => 'sign out logout', 'lozink*' => 'password',
        'sifr*' => 'password', 'jezik*' => 'language', 'jezic*' => 'language', 'prevod*' => 'language', 'naslov*' => 'title heading', 'podnaslov*' => 'subtitle',
        'tekst*' => 'text', 'poruk*' => 'message', 'obavest*' => 'notification toast', 'obavijest*' => 'notification toast', 'notifikacij*' => 'notification toast',
        'dugm*' => 'button', 'ikon*' => 'icon', 'konzol*' => 'console', 'server*' => 'server', 'kartic*' => 'card', 'boj*' => 'colour', 'velicin*' => 'size',
        'sirin*' => 'width', 'visin*' => 'height', 'sakrij*' => 'hide', 'prikaz*' => 'show', 'pokaz*' => 'show', 'dobrodosl*' => 'welcome', 'pozdrav*' => 'welcome',
        'meni*' => 'menu sidebar', 'bocn*' => 'sidebar', 'pretrag*' => 'search', 'pretraz*' => 'search', 'adres*' => 'address', 'ip' => 'ip address',
        'zastav*' => 'flag', 'lokacij*' => 'location', 'graf*' => 'chart graph', 'grafikon*' => 'chart', 'disk*' => 'disk', 'memorij*' => 'memory', 'mrez*' => 'network',
        'procesor*' => 'cpu', 'korisni*' => 'user users', 'podkorisni*' => 'subusers', 'nalog*' => 'account', 'profil*' => 'account', 'pozadin*' => 'background',
        'slik*' => 'image picture', 'logo*' => 'logo', 'ime' => 'name', 'imena' => 'names', 'naziv*' => 'name', 'stranic*' => 'page', 'stran*' => 'page', 'link*' => 'link',
        'veza' => 'link', 'futer*' => 'footer', 'podnozj*' => 'footer', 'potpis*' => 'credit footer', 'zaglavlj*' => 'header top bar', 'gornj*' => 'top', 'donj*' => 'bottom',
        'font size' => 'text size', 'text size' => 'text size', 'velicin* font*' => 'text size', 'velicin* slov*' => 'text size', 'velicin* teksta' => 'text size',
        'schriftgroesse' => 'text size', 'schriftgrosse' => 'text size', 'tamano de fuente' => 'text size', 'taille de police' => 'text size', 'dimensione del carattere' => 'text size',
        'tamanho da fonte' => 'text size', 'betumeret' => 'text size', 'razmer shrifta' => 'text size', 'promenu jezika' => 'language switcher', 'promena jezika' => 'language switcher', 'promjenu jezika' => 'language switcher', 'izbor jezika' => 'language switcher',
        'biranje jezika' => 'language switcher', 'dole' => 'bottom', 'dolje' => 'bottom', 'gore' => 'top', 'dno' => 'bottom', 'vrh' => 'top', 'levo' => 'left', 'lijevo' => 'left', 'desno' => 'right', 'sredin*' => 'center middle', 'centar*' => 'center', 'animacij*' => 'animation', 'ucitavanj*' => 'loading preloader loader',
        'loader*' => 'loader preloader', 'oglas*' => 'ads', 'reklam*' => 'ads', 'kolacic*' => 'cookie', 'tiket*' => 'ticket tickets', 'podrsk*' => 'support ticket',
        'forum*' => 'forum', 'naplat*' => 'billing', 'placanj*' => 'payment billing', 'faktur*' => 'invoice', 'racun*' => 'invoice', 'cena' => 'price', 'cene' => 'price', 'cenu' => 'price', 'cijen*' => 'price', 'valut*' => 'currency',
        'besplatn*' => 'free', 'poddomen*' => 'subdomain subdomains', 'domen*' => 'domain', 'bekap*' => 'backup backups', 'rezervn*' => 'backup', 'fajl*' => 'file files',
        'datotek*' => 'file files', 'baz*' => 'database databases', 'igrac*' => 'player players', 'mapa' => 'map', 'mape' => 'map', 'svet' => 'world', 'sveta' => 'world', 'svetu' => 'world', 'svetovi' => 'world', 'svijet' => 'world', 'svijeta' => 'world',
        'dodat*' => 'plugin addon', 'plugin*' => 'plugin', 'modov*' => 'mods', 'mod' => 'mod', 'raspored*' => 'schedule schedules layout', 'zakazan*' => 'schedule',
        'aktivnost*' => 'activity', 'dnevnik*' => 'log', 'zapis*' => 'log', 'upozorenj*' => 'alert warning', 'resurs*' => 'resource', 'prenos*' => 'transfer', 'premest*' => 'transfer',
        'aplikacij*' => 'app', 'telefon*' => 'phone phones', 'mobil*' => 'phone mobile', 'sat' => 'clock time', 'vreme' => 'time', 'vrijeme' => 'time', 'sekund*' => 'seconds',
        'minut*' => 'minutes', 'dan' => 'day', 'dana' => 'days', 'dani' => 'days', 'sati' => 'hours', 'sata' => 'hours', 'broj*' => 'number', 'kolicin*' => 'amount', 'procen*' => 'percent',
        'senk*' => 'shadow', 'sjen*' => 'shadow', 'sjaj*' => 'glow', 'zamucenj*' => 'blur', 'zamuc*' => 'blur', 'providn*' => 'opacity', 'prozirn*' => 'opacity',
        'ivic*' => 'corner radius edge', 'ugl*' => 'corner', 'okvir*' => 'border', 'ivica' => 'border', 'linij*' => 'line lines', 'razmak*' => 'gap spacing', 'prostor*' => 'space spacing',
        'font*' => 'font', 'slov*' => 'font letters text', 'stil*' => 'style', 'izgled*' => 'look style', 'tamn*' => 'dark', 'svetl*' => 'light', 'svijetl*' => 'light', 'rezim*' => 'mode',
        'prekidac*' => 'switch', 'prebacivac*' => 'switcher', 'zvuk*' => 'sound', 'video*' => 'video', 'youtube' => 'youtube', 'admin*' => 'admin', 'statistik*' => 'statistics stats',
        'statusn*' => 'status', 'status*' => 'status', 'pokreni' => 'start', 'pokretanj*' => 'start startup', 'restart*' => 'restart', 'zaustav*' => 'stop',
        'ubij*' => 'kill', 'napajanj*' => 'power', 'komand*' => 'command commands', 'unos*' => 'input', 'istorij*' => 'history', 'povijest*' => 'history', 'vremensk*' => 'timestamps time',
        'boje teksta' => 'text colour', 'reklamn*' => 'ads', 'trajanj*' => 'duration show for', 'pozicij*' => 'position', 'polozaj*' => 'position', 'mesto' => 'position place',
        'mjesto' => 'position place', 'gde' => 'where', 'gdje' => 'where', 'kategorij*' => 'category', 'plan*' => 'plan plans', 'kupon*' => 'coupon', 'popust*' => 'discount',
        'preporuk*' => 'referral referrals', 'balans*' => 'balance', 'stanje' => 'balance', 'nagrad*' => 'reward', 'mejl*' => 'mail email', 'email*' => 'email mail', 'posta' => 'mail',
        'drzav*' => 'country', 'zemlj*' => 'country', 'vodic*' => 'guide', 'pomoc*' => 'help', 'opis*' => 'description', 'kljucn* rec*' => 'keywords', 'pretrazivac*' => 'search engines seo',
        'najav*' => 'announcement announcements', 'vest*' => 'announcement news', 'vijest*' => 'announcement news', 'promo*' => 'promo', 'baner*' => 'banner', 'kartica servera' => 'server card',
        'otvaranj*' => 'open', 'otvori' => 'open', 'kopir*' => 'copy', 'brisanj*' => 'delete', 'obris*' => 'delete', 'automatsk*' => 'automatic', 'pravila' => 'rules terms',
        'uslov*' => 'terms', 'kompanij*' => 'company', 'firma' => 'company', 'jaca' => 'strength', 'jacin*' => 'strength', 'brzin*' => 'speed', 'zum*' => 'zoom', 'uvecanj*' => 'zoom',
        'osvetljenj*' => 'brightness', 'tamnjenj*' => 'darkness darken', 'gost*' => 'guests', 'clan*' => 'member members', 'avatar*' => 'avatar', 'slicic*' => 'avatar picture',
        'igr*' => 'game games', 'jaje' => 'egg', 'jaja' => 'eggs', 'cvor*' => 'node', 'nod*' => 'node', 'portov*' => 'port ports', 'port' => 'port', 'dozvol*' => 'allow',
        'zabran*' => 'block blocked', 'blokir*' => 'block blocked', 'dnevn*' => 'daily day', 'nedelj*' => 'weekly', 'mesec*' => 'monthly', 'mjesec*' => 'monthly',
        // German
        'anmeld*' => 'sign in login', 'registrier*' => 'sign up register', 'sprach*' => 'language', 'ueberschrift*' => 'title heading', 'uberschrift*' => 'title heading',
        'titel*' => 'title', 'nachricht*' => 'message', 'benachrichtig*' => 'notification toast', 'knopf*' => 'button', 'schaltflaech*' => 'button', 'konsol*' => 'console',
        'karte*' => 'card', 'farb*' => 'colour', 'groess*' => 'size', 'grosse' => 'size', 'breit*' => 'width', 'hoeh*' => 'height', 'ausblend*' => 'hide', 'verstecken' => 'hide',
        'anzeig*' => 'show', 'zeig*' => 'show', 'willkommen*' => 'welcome', 'seitenleiste*' => 'sidebar', 'suche*' => 'search', 'flagge*' => 'flag', 'standort*' => 'location',
        'benutzer*' => 'user users', 'konto*' => 'account', 'hintergrund*' => 'background', 'bild*' => 'image picture', 'seite*' => 'page', 'fusszeile*' => 'footer',
        'werbung*' => 'ads', 'zahlung*' => 'payment billing', 'rechnung*' => 'invoice', 'kostenlos*' => 'free', 'datei*' => 'file files', 'spieler*' => 'player players',
        'schatten*' => 'shadow', 'leuchten*' => 'glow', 'ecke*' => 'corner radius', 'schrift*' => 'font text', 'dunkel*' => 'dark', 'hell' => 'light', 'helle*' => 'light', 'modus' => 'mode', 'ton' => 'sound',
        'einschalt*' => 'on', 'ausschalt*' => 'off',
        // Spanish / Portuguese / Italian / French
        'idioma*' => 'language', 'lingua*' => 'language', 'langue*' => 'language', 'titulo*' => 'title heading', 'titolo*' => 'title heading', 'titre*' => 'title heading',
        'mensaje*' => 'message', 'mensagem*' => 'message', 'messaggi*' => 'message', 'notificac*' => 'notification toast', 'notifica*' => 'notification toast',
        'boton*' => 'button', 'botao*' => 'button', 'botoes' => 'button', 'pulsant*' => 'button', 'bouton*' => 'button', 'consola*' => 'console', 'tarjet*' => 'card', 'cartao*' => 'card',
        'cartoes' => 'card', 'scheda*' => 'card', 'schede' => 'card', 'carte*' => 'card', 'color*' => 'colour', 'colore*' => 'colour', 'couleur*' => 'colour', 'cor' => 'colour', 'cores' => 'colour',
        'tamano*' => 'size', 'tamanho*' => 'size', 'dimensione*' => 'size', 'taille*' => 'size', 'ocultar*' => 'hide', 'esconder*' => 'hide', 'nascond*' => 'hide', 'cacher*' => 'hide', 'masquer*' => 'hide',
        'mostrar*' => 'show', 'mostra*' => 'show', 'afficher*' => 'show', 'bienvenid*' => 'welcome', 'benvenut*' => 'welcome', 'bienvenue*' => 'welcome', 'bem vind*' => 'welcome',
        'barra lateral' => 'sidebar', 'barre laterale' => 'sidebar', 'busqueda*' => 'search', 'pesquisa*' => 'search', 'ricerca*' => 'search', 'recherche*' => 'search',
        'usuario*' => 'user users', 'utente*' => 'user users', 'utilisateur*' => 'user users', 'fondo*' => 'background', 'fundo*' => 'background', 'sfondo*' => 'background', 'fond' => 'background',
        'imagen*' => 'image picture', 'imagem*' => 'image picture', 'immagine*' => 'image picture', 'pagina*' => 'page', 'pied de page' => 'footer', 'rodape*' => 'footer', 'pie de pagina' => 'footer',
        'anuncio*' => 'ads announcement', 'publicite*' => 'ads', 'pubblicit*' => 'ads', 'pago*' => 'payment billing', 'pagamento*' => 'payment billing', 'paiement*' => 'payment billing',
        'factura*' => 'invoice', 'fattura*' => 'invoice', 'facture*' => 'invoice', 'gratis' => 'free', 'gratuit*' => 'free', 'archivo*' => 'file files', 'arquivo*' => 'file files',
        'jugador*' => 'player players', 'jogador*' => 'player players', 'giocator*' => 'player players', 'joueur*' => 'player players', 'sombra*' => 'shadow', 'ombra*' => 'shadow', 'ombre*' => 'shadow',
        'brillo*' => 'glow', 'brilho*' => 'glow', 'bagliore*' => 'glow', 'lueur*' => 'glow', 'esquina*' => 'corner radius', 'canto*' => 'corner radius', 'angol*' => 'corner radius', 'coin*' => 'corner radius',
        'fuente*' => 'font', 'fonte*' => 'font', 'carattere*' => 'font', 'police*' => 'font', 'oscur*' => 'dark', 'escur*' => 'dark', 'scur*' => 'dark', 'sombre*' => 'dark',
        'claro*' => 'light', 'chiar*' => 'light', 'clair*' => 'light', 'modo*' => 'mode', 'activar*' => 'on', 'ativar*' => 'on', 'attiva*' => 'on', 'activer*' => 'on',
        'desactivar*' => 'off', 'desativar*' => 'off', 'disattiva*' => 'off', 'desactiver*' => 'off',
        // Hungarian
        'bejelentkez*' => 'sign in login', 'regisztrac*' => 'sign up register', 'nyelv*' => 'language', 'cim*' => 'title', 'uzenet*' => 'message', 'ertesites*' => 'notification toast',
        'gomb*' => 'button', 'konzol' => 'console', 'kartya*' => 'card', 'szin*' => 'colour', 'meret*' => 'size', 'elrejt*' => 'hide', 'mutat*' => 'show', 'udvozl*' => 'welcome',
        'oldalsav*' => 'sidebar', 'kereses*' => 'search', 'felhasznalo*' => 'user users', 'hatter*' => 'background', 'kep' => 'image picture', 'kepe*' => 'image picture', 'kepek*' => 'image picture', 'oldal*' => 'page', 'hirdetes*' => 'ads',
        'fizetes*' => 'payment billing', 'szamla*' => 'invoice', 'ingyenes*' => 'free', 'fajl' => 'file', 'jatekos*' => 'player players', 'arnyek*' => 'shadow', 'ragyog*' => 'glow',
        'sarok*' => 'corner radius', 'betu*' => 'font text', 'sotet*' => 'dark', 'vilagos*' => 'light', 'mod' => 'mode', 'bekapcs*' => 'on', 'kikapcs*' => 'off',
        // Russian (transliterated)
        'vhod*' => 'sign in login', 'registrac*' => 'sign up register', 'jazyk*' => 'language', 'zagolov*' => 'title heading', 'soobshh*' => 'message', 'uvedomlen*' => 'notification toast',
        'knopk*' => 'button', 'konsol*' => 'console', 'kartochk*' => 'card', 'cvet*' => 'colour', 'razmer*' => 'size', 'skryt*' => 'hide', 'pokazat*' => 'show', 'privetstv*' => 'welcome',
        'bokov*' => 'sidebar', 'poisk*' => 'search', 'polzovatel*' => 'user users', 'fon' => 'background', 'kartink*' => 'image picture', 'stranic*' => 'page', 'reklam*' => 'ads',
        'oplat*' => 'payment billing', 'schet*' => 'invoice', 'besplatn*' => 'free', 'fajl*' => 'file files', 'igrok*' => 'player players', 'ten' => 'shadow', 'svechen*' => 'glow',
        'ugl*' => 'corner radius', 'shrift*' => 'font', 'temn*' => 'dark', 'svetl*' => 'light', 'rezhim*' => 'mode', 'vkljuch*' => 'on', 'vykljuch*' => 'off',
    ];

    /** Words that switch something on / off, in every language (normalized). */
    private const ON = ['on', 'enable', 'enabled', 'show', 'display', 'activate', 'turn on', 'switch on', 'yes', 'add', 'allow', 'ukljuci', 'ukljuc*', 'upali', 'prikazi', 'prikazati',
        'pokazi', 'aktiviraj*', 'omoguci*', 'dozvoli*', 'dodaj', 'stavi', 'pusti', 'einschalt*', 'aktivier*', 'anzeig*', 'zeig*', 'erlaub*', 'activa*', 'ativa*',
        'attiva*', 'active*', 'activer', 'mostrar', 'mostra', 'affiche*', 'muestra', 'habilita*', 'abilita*', 'bekapcs*', 'mutasd', 'engedelyez*', 'vkljuch*', 'pokazh*', 'vklyuch*'];
    private const OFF = ['off', 'disable', 'disabled', 'hide', 'remove', 'deactivate', 'turn off', 'switch off', 'no', 'not', 'without', 'block', 'iskljuci', 'iskljuc*', 'ugasi',
        'sakrij', 'sakriti', 'ukloni', 'makni', 'skloni', 'onemoguci*', 'zabrani*', 'izbaci', 'bez', 'ne', 'aus', 'ausschalt*', 'deaktivier*', 'ausblend*', 'versteck*', 'entfern*', 'ohne',
        'kein*', 'desactiva*', 'desativa*', 'disattiva*', 'desactive*', 'ocult*', 'escond*', 'nascond*', 'cacher', 'cachez', 'masque*', 'quita*', 'sin', 'sem', 'senza', 'sans', 'kikapcs*',
        'elrejt*', 'tilt*', 'vykljuch*', 'skryt*', 'ubrat*', 'otkljuch*'];
    private const UP = ['more', 'bigger', 'larger', 'higher', 'increase', 'longer', 'wider', 'stronger', 'vise', 'veci', 'veca', 'vece', 'jace', 'jaci', 'duze', 'duzi', 'sire', 'siri',
        'povecaj*', 'uvecaj*', 'mehr', 'groesser*', 'grosser*', 'hoeher*', 'laenger*', 'mas', 'mayor', 'piu', 'plus', 'mais', 'maior', 'tobb', 'nagyobb', 'bolshe'];
    private const DOWN = ['less', 'smaller', 'lower', 'decrease', 'shorter', 'narrower', 'weaker', 'manje', 'manji', 'manja', 'slabije', 'slabiji', 'krace', 'kraci', 'uze', 'uzi',
        'smanji*', 'umanji*', 'weniger', 'kleiner*', 'niedriger*', 'kuerzer*', 'menos', 'menor', 'meno', 'moins', 'kevesebb', 'kisebb', 'menshe'];

    /** @var array<string, array{field: array<string, mixed>, section: string, title: string, heading: string, addon: string, addon_title: string, doc: array<string, float>}>|null */
    private static ?array $catalog = null;

    /** @var array<string, int> token => number of settings that have it */
    private static array $df = [];

    /* ------------------------------------------------------------------ catalog */

    /** @return array<string, array{field: array<string, mixed>, section: string, title: string, heading: string, addon: string, addon_title: string, doc: array<string, float>}> */
    public static function catalog(): array
    {
        if (self::$catalog !== null) {
            return self::$catalog;
        }
        $out = [];
        foreach (NexoraSchema::sections() as $section) {
            $groups = [['fields' => $section['fields'], 'id' => '', 'title' => '']];
            foreach ($section['addons'] ?? [] as $addon) {
                $groups[] = ['fields' => $addon['fields'], 'id' => (string) $addon['id'], 'title' => (string) $addon['title']];
            }
            foreach ($groups as $g) {
                $heading = '';
                foreach ($g['fields'] as $field) {
                    if (($field['type'] ?? '') === 'heading') {
                        $heading = (string) ($field['label'] ?? '');
                        continue;
                    }
                    $key = $field['key'] ?? null;
                    if (! is_string($key) || ! in_array($field['type'] ?? '', self::TYPES, true) || in_array($key, self::NEVER, true)
                        || str_ends_with($key, '_client_secret') || ! empty($field['hidden'])) {
                        continue;
                    }
                    $doc = [];
                    $add = static function (string $text, float $w) use (&$doc): void {
                        foreach (self::tokens($text) as $t) {
                            $doc[$t] = max($doc[$t] ?? 0, $w);
                        }
                    };
                    $add((string) $section['title'], 1.0);
                    $add($g['title'], 1.6);
                    $add($heading, 1.4);
                    $add(str_replace('_', ' ', $key), 1.6);
                    $add((string) ($field['label'] ?? ''), 3.0);
                    $out[$key] = [
                        'field' => $field, 'section' => (string) $section['id'], 'title' => (string) $section['title'], 'heading' => $heading,
                        'addon' => $g['id'], 'addon_title' => $g['title'], 'doc' => $doc,
                    ];
                }
            }
        }
        self::$df = [];
        foreach ($out as $c) {
            foreach (array_keys($c['doc']) as $t) {
                self::$df[$t] = (self::$df[$t] ?? 0) + 1;
            }
        }

        return self::$catalog = $out;
    }

    /** English words of a text, singular, without stop words. @return list<string> */
    public static function tokens(string $text): array
    {
        $text = ThemeAiLocal::normalize($text);
        $out = [];
        foreach (explode(' ', $text) as $w) {
            if ($w === '' || str_starts_with($w, '#')) {
                continue;
            }
            $w = self::stem($w);
            if ($w !== '' && ! in_array($w, self::STOP, true)) {
                $out[] = $w;
            }
        }

        return array_values(array_unique($out));
    }

    private static function stem(string $w): string
    {
        $w = ['color' => 'colour', 'colors' => 'colour', 'colours' => 'colour', 'grey' => 'gray', 'centre' => 'center', 'centred' => 'center', 'centered' => 'center',
            'signup' => 'sign', 'login' => 'sign', 'signin' => 'sign', 'logout' => 'sign', 'toasts' => 'toast', 'notifications' => 'notification', 'subusers' => 'subuser'][$w] ?? $w;
        if (strlen($w) > 4 && str_ends_with($w, 'ies')) {
            return substr($w, 0, -3) . 'y';
        }
        if (strlen($w) > 3 && str_ends_with($w, 's') && ! str_ends_with($w, 'ss') && ! str_ends_with($w, 'us')) {
            return substr($w, 0, -1);
        }

        return $w;
    }

    /* ------------------------------------------------------------------ matching */

    /**
     * The setting a part of a request is about, and its new value.
     *
     * @param string               $raw    the part as written (for texts in quotes)
     * @param array<string, string> $values current values
     * @return array{status: 'set'|'ask'|'none', key?: string, value?: string, label?: string, options?: list<string>, kind?: string, candidates?: list<string>}
     */
    public static function resolve(string $raw, array $values, ?string $colorHex = null, string $lang = 'en', ?string $search = null): array
    {
        $catalog = self::catalog();
        $quoted = self::quoted($raw);
        // What is written in quotes is the new text, not words to search with.
        if ($search === null) {
            $search = $quoted !== null ? str_replace($quoted, ' ', $raw) : $raw;
        } elseif ($quoted !== null) {
            $search = str_replace(ThemeAiLocal::normalize($quoted), ' ', $search);
        }
        $norm = ThemeAiLocal::normalize($search);
        $words = array_values(array_filter(explode(' ', $norm), fn (string $w): bool => $w !== '' && ! str_starts_with($w, '#')));
        $query = self::translate($words, $norm);
        if ($query === []) {
            return ['status' => 'none'];
        }

        $on = self::hasAny($words, $norm, self::ON);
        // Portuguese / Italian "no", "ne" are "in the" / "of it".
        $offWords = in_array($lang, ['pt', 'it'], true) ? array_values(array_diff($words, ['no', 'ne'])) : $words;
        $off = self::hasAny($offWords, $norm, self::OFF);
        $up = self::hasAny($words, $norm, self::UP);
        $down = self::hasAny($words, $norm, self::DOWN);
        $number = preg_match('/(?<![#\w])(-?\d{1,5}(?:[.,]\d+)?)\s*(px|%|s|sec|ms)?\b/u', $search, $m) ? (float) str_replace(',', '.', $m[1]) : null;
        $n = max(1, count($catalog));

        $scored = [];
        foreach ($catalog as $key => $c) {
            $score = 0.0;
            $hit = 0;
            foreach ($query as $q) {
                if (isset($c['doc'][$q])) {
                    $score += $c['doc'][$q] * log(1 + $n / max(1, self::$df[$q] ?? 1));
                    $hit++;
                }
            }
            if ($hit === 0) {
                continue;
            }
            $f = $c['field'];
            $label = self::tokens((string) ($f['label'] ?? ''));
            if ($label !== []) {
                // The more words of the label were said, the surer; words of the label nobody said count against it.
                $said = count(array_intersect($label, $query));
                $score += 4.0 * $said / count($label) - 2.0 * (count($label) - $said);
            }
            // Words that were said but are nowhere in this setting.
            foreach ($query as $q) {
                if (! isset($c['doc'][$q])) {
                    $score -= 0.35 * log(1 + $n / max(1, self::$df[$q] ?? 1));
                }
            }
            $type = (string) $f['type'];
            $option = in_array($type, ['select', 'choice'], true) ? (self::option($f, $words, $norm) ?? self::option($f, $query, implode(' ', $query))) : null;
            if ($number !== null && ! in_array($type, ['range', 'text', 'textarea'], true)) {
                $score -= 1.5; // a number is said, but this setting takes none
            }
            if ($option !== null) {
                // The words of the option count like words of the label ("bottom right" of Position).
                $optTokens = self::tokens(str_replace(['-', '_'], ' ', $option . ' ' . (is_string($f['options'][$option] ?? null) ? $f['options'][$option] : '')));
                $score += 3.5;
                foreach (array_intersect($optTokens, $query) as $q) {
                    if (! isset($c['doc'][$q])) {
                        $score += 3.0 * log(1 + $n / max(1, self::$df[$q] ?? 1));
                    }
                }
            }
            if ($type === 'toggle' && ($on || $off)) {
                $score += 1.5;
            }
            if ($type === 'range' && ($number !== null || $up || $down)) {
                $score += 1.5;
            }
            if (in_array($type, ['text', 'textarea'], true) && $quoted !== null) {
                $score += 3.0;
            }
            if ($type === 'color' && $colorHex !== null) {
                $score += 3.0;
            }
            // An addon's main switch ("tickets on") wins over the settings inside that addon.
            if ($type === 'toggle' && $c['addon'] !== '' && str_ends_with($key, '_enabled') && ($on || $off)) {
                $score += 1.2;
            }
            $scored[$key] = ['score' => $score, 'option' => $option];
        }
        if ($scored === []) {
            return ['status' => 'none'];
        }
        uasort($scored, fn (array $a, array $b): int => $b['score'] <=> $a['score']);
        $keys = array_keys($scored);
        $best = $keys[0];
        $top = $scored[$best]['score'];
        if ($top < 5.0) {
            return ['status' => 'none'];
        }
        // Two different settings fit about equally well: ask.
        $close = array_values(array_filter($keys, fn (string $k): bool => $scored[$k]['score'] >= $top * 0.9));
        if (count($close) > 1) {
            $labels = [];
            foreach (array_slice($close, 0, 4) as $k) {
                $labels[$k] = self::name($k);
            }
            if (count(array_unique($labels)) > 1) {
                return ['status' => 'ask', 'kind' => 'which', 'candidates' => array_values(array_unique($labels))];
            }
        }

        $c = $catalog[$best];
        $f = $c['field'];
        $label = self::name($best);
        $current = (string) ($values[$best] ?? $f['default'] ?? '');
        switch ($f['type']) {
            case 'toggle':
                $value = $off && ! ($on && self::lastIs($norm, self::ON)) ? '0' : ($on ? '1' : ($current === '1' ? '0' : '1'));
                break;
            case 'range':
                $min = (float) $f['min'];
                $max = (float) $f['max'];
                $step = (float) ($f['step'] ?? 1);
                if ($number !== null) {
                    $v = $number;
                } elseif ($up || $down) {
                    $delta = max($step, round(($max - $min) / 8 / $step) * $step);
                    $v = (float) $current + ($up ? $delta : -$delta);
                } else {
                    return ['status' => 'ask', 'kind' => 'number', 'label' => $label, 'options' => [self::num($min), self::num($max)]];
                }
                $v = max($min, min($max, $v));
                $value = fmod($step, 1.0) !== 0.0 ? (string) (round($v / $step) * $step) : (string) (int) round($v);
                break;
            case 'select':
            case 'choice':
                $value = $scored[$best]['option'];
                if ($value === null) {
                    $opts = [];
                    foreach ((array) ($f['options'] ?? []) as $k => $l) {
                        $opts[] = is_string($l) && $l !== '' ? $l : (string) $k;
                    }

                    return ['status' => 'ask', 'kind' => 'option', 'label' => $label, 'options' => array_slice($opts, 0, 12)];
                }
                break;
            case 'color':
                if ($colorHex === null) {
                    return ['status' => 'ask', 'kind' => 'color', 'label' => $label];
                }
                $value = $colorHex;
                break;
            default: // text, textarea
                $text = $quoted ?? self::afterTo($raw);
                if ($text === null) {
                    return ['status' => 'ask', 'kind' => 'text', 'label' => $label];
                }
                $value = $text;
        }

        return ['status' => 'set', 'key' => $best, 'value' => (string) $value, 'label' => $label];
    }

    /** "Section → Label" style name of a setting for the answers. */
    public static function name(string $key): string
    {
        $c = self::catalog()[$key] ?? null;
        if ($c === null) {
            return $key;
        }
        $where = $c['addon_title'] !== '' ? $c['addon_title'] : $c['title'];

        return $where . ' → ' . trim((string) ($c['field']['label'] ?? $key));
    }

    /** @param list<string> $words @return list<string> English search words */
    private static function translate(array $words, string $norm): array
    {
        $out = [];
        foreach (self::DICT as $stem => $en) {
            if (str_contains($stem, ' ')) {
                if (preg_match('/(^| )' . str_replace(['\*', ' '], ['[a-z0-9]*', ' +'], preg_quote($stem, '/')) . '( |$)/', $norm)) {
                    array_push($out, ...explode(' ', $en));
                }
            }
        }
        foreach ($words as $w) {
            $hit = false;
            foreach (self::DICT as $stem => $en) {
                if (! str_contains($stem, ' ') && (str_ends_with($stem, '*') ? str_starts_with($w, substr($stem, 0, -1)) : $w === $stem)) {
                    array_push($out, ...explode(' ', $en));
                    $hit = true;
                    break;
                }
            }
            if (! $hit) {
                $out[] = $w; // English (or a name like "Discord", "PayPal") as it is
            }
        }
        $tokens = [];
        foreach ($out as $w) {
            $w = self::stem($w);
            if ($w !== '' && ! in_array($w, self::STOP, true) && strlen($w) > 1) {
                $tokens[] = $w;
            }
        }

        return array_values(array_unique($tokens));
    }

    /** The option of a select a sentence names ("position top center", "style glass"). */
    private static function option(array $field, array $words, string $norm): ?string
    {
        $best = null;
        $bestLen = 0;
        foreach ((array) ($field['options'] ?? []) as $k => $label) {
            foreach ([(string) $k, is_string($label) ? $label : ''] as $name) {
                $n = ThemeAiLocal::normalize(str_replace(['-', '_'], ' ', $name));
                if ($n === '' || strlen($n) < 2) {
                    continue;
                }
                // The first words of a long option label are enough ("Every page" of "Every page (default)").
                $short = implode(' ', array_slice(explode(' ', $n), 0, 3));
                foreach ([$n, $short] as $cand) {
                    if (strlen($cand) > $bestLen && str_contains(' ' . $norm . ' ', ' ' . $cand . ' ')) {
                        $best = (string) $k;
                        $bestLen = strlen($cand);
                    }
                }
            }
        }

        return $best;
    }

    private static function hasAny(array $words, string $norm, array $list): bool
    {
        foreach ($list as $s) {
            if (str_contains($s, ' ')) {
                if (str_contains(' ' . $norm . ' ', ' ' . $s . ' ')) {
                    return true;
                }
                continue;
            }
            foreach ($words as $w) {
                if (str_ends_with($s, '*') ? str_starts_with($w, substr($s, 0, -1)) : $w === $s) {
                    return true;
                }
            }
        }

        return false;
    }

    /** True when the last on/off word of the sentence is from $list ("hide it, no, show it" → show). */
    private static function lastIs(string $norm, array $list): bool
    {
        $words = explode(' ', $norm);
        for ($i = count($words) - 1; $i >= 0; $i--) {
            $w = $words[$i];
            if (self::hasAny([$w], $w, self::ON) || self::hasAny([$w], $w, self::OFF)) {
                return self::hasAny([$w], $w, $list);
            }
        }

        return false;
    }

    /** Text in quotes: "…", “…”, „…“, «…», '…' */
    public static function quoted(string $raw): ?string
    {
        if (preg_match('/["“„«»”]([^"“”„«»]{1,300})["”“«»]/u', $raw, $m) || preg_match("/(?:^|\\s)['‘]([^'’]{1,300})['’](?:\\s|$|[.,!?])/u", $raw, $m)) {
            $t = trim($m[1]);

            return $t !== '' ? $t : null;
        }

        return null;
    }

    /** "change the welcome title to Hello there" → "Hello there" (only after an explicit "to" / "na" / ":"). */
    private static function afterTo(string $raw): ?string
    {
        if (preg_match('/.*(?:\s(?:to|na|u|auf|zu|en|a|para|per|sur|на|в)\s|:\s*|=\s*)([^:=]{1,200})$/isu', $raw, $m)) {
            $t = trim($m[1], " \t\n.!");

            return $t !== '' && mb_strlen($t) <= 200 ? $t : null;
        }

        return null;
    }

    private static function num(float $n): string
    {
        return fmod($n, 1.0) === 0.0 ? (string) (int) $n : (string) $n;
    }
}
