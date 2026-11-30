<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:bb452eb734
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * Nexora AI: the AI Designer's own engine, built into the theme (1.70.0).
 *
 * No API key, no external service, no costs and nothing leaves the server: the request is read right here.
 * It understands design wishes in English, Serbian / Croatian / Bosnian (Latin and Cyrillic), German,
 * Spanish, French, Italian, Portuguese, Hungarian and Russian:
 *
 *   colours        "red", "svetlo plava", "dunkelgrün", "neon pink", "#ff3366"
 *   where          primary / buttons, accent, background, sidebar, cards, text, sign in page, glow
 *   whole styles   dark / light, darker / lighter, rounded / sharp, glass, outline, minimal, gaming, business,
 *                  elegant, modern, futuristic, soft, gradient, patterns, aurora, glow on / off / stronger
 *   looks          every Look by name, plus Minecraft, Rust, GTA / FiveM, CS / Valorant, cyberpunk, synthwave,
 *                  hacker / terminal, premium, "surprise me", "reset"
 *   texts          fonts by name, bigger / smaller text, compact / roomy menu, centred sign in page ...
 *
 * The request is split into parts ("red sidebar and blue buttons" = two parts), every part gets its own
 * targets, colours and styles. A colour builds a whole matching palette (dark and light mode, readable
 * contrast). The answer goes through ThemeAi::apply(), the same checks as everything else in the editor.
 */
final class ThemeAiLocal
{
    /** Colours: name => [hex, stems]. A stem ending in * matches the start of a word, otherwise the whole word. */
    private const COLORS = [
        'red' => ['#ef4444', ['red', 'crven*', 'crvn*', 'rot', 'rote', 'roten', 'roter', 'rotes', 'rojo', 'roja', 'rojos', 'rouge*', 'rosso', 'rossa', 'rossi', 'vermelh*', 'piros*', 'krasn*', 'kirmizi']],
        'crimson' => ['#dc2626', ['crimson', 'blood', 'krvav*', 'krv', 'blut*', 'sangre', 'sang', 'sangue', 'karmin*', 'scarlet', 'skerlet*']],
        'maroon' => ['#be123c', ['maroon', 'bordo', 'bordeaux', 'burgund*', 'weinrot*', 'granat*']],
        'orange' => ['#f97316', ['orange*', 'narandz*', 'narancast*', 'naranc*', 'naranja*', 'arancion*', 'laranja*', 'narancs*', 'oranzh*']],
        'amber' => ['#f59e0b', ['amber', 'cilibar*', 'cilibarn*', 'bernstein*', 'ambar', 'ambre', 'ambra']],
        'yellow' => ['#eab308', ['yellow', 'zut*', 'gelb*', 'amarill*', 'jaune*', 'giall*', 'amarel*', 'sarga*', 'zhelt*']],
        'gold' => ['#d4a72c', ['gold*', 'zlat*', 'dorad*', 'dore', 'doree', 'dorat*', 'oro', 'ouro', 'arany*', 'zolot*']],
        'lime' => ['#a3e635', ['lime', 'lima', 'limet*', 'limeta']],
        'green' => ['#22c55e', ['green', 'zelen*', 'grun', 'grune*', 'gruen*', 'grun*', 'verde*', 'vert', 'verte', 'verts', 'verdi', 'zold*']],
        'emerald' => ['#10b981', ['emerald*', 'smaragd*', 'esmeralda*', 'emeraude*', 'smeraldo*']],
        'mint' => ['#34d399', ['mint*', 'menta', 'metvic*', 'minze', 'menthe', 'myatn*']],
        'teal' => ['#14b8a6', ['teal', 'petrolej*', 'petrol*', 'petrolio']],
        'turquoise' => ['#2dd4bf', ['turquoise*', 'tirkiz*', 'turkis*', 'tuerkis*', 'turquesa*', 'turchese*', 'turkiz*', 'biryuz*']],
        'cyan' => ['#22d3ee', ['cyan', 'cijan*', 'cian', 'ciano', 'zyan*', 'cyaan']],
        'sky' => ['#38bdf8', ['sky', 'skyblue', 'himmelblau*', 'celeste*', 'azzurr*', 'azur*', 'nebesk*', 'golub*']],
        'blue' => ['#3b82f6', ['blue', 'plav*', 'blau*', 'azul*', 'bleu*', 'blu', 'kek', 'kekk*', 'sinij', 'siniy', 'sinii', 'sinyaya', 'sinee', 'sinim', 'sinej']],
        'navy' => ['#1d4ed8', ['navy', 'marin*', 'teget*', 'tamnoplav*', 'dunkelblau*', 'marino']],
        'indigo' => ['#6366f1', ['indigo*', 'indig*']],
        'purple' => ['#8b5cf6', ['purple', 'ljubicast*', 'ljubic*', 'lila', 'lil', 'violet*', 'viola', 'viole*', 'morad*', 'roxo', 'roxa', 'fialet*', 'fiolet*', 'purpur*', 'lilla']],
        'lavender' => ['#a78bfa', ['lavand*', 'lavender*', 'lavendel*', 'levandul*']],
        'magenta' => ['#d946ef', ['magenta*', 'fuchsia*', 'fuksij*', 'fucsia*']],
        'pink' => ['#ec4899', ['pink', 'roz*', 'rosa', 'rosado', 'rosada', 'rozov*', 'rozsaszin*']],
        'rose' => ['#f43f5e', ['rose', 'ruby', 'rubin*']],
        'coral' => ['#fb7185', ['coral*', 'koral*', 'korall*', 'corail']],
        'peach' => ['#fdba74', ['peach', 'breskv*', 'pfirsich*', 'melocoton', 'pesca', 'pessego']],
        'brown' => ['#b45309', ['brown', 'braon*', 'smed*', 'braun*', 'marron*', 'castan*', 'barna*', 'korichnev*']],
        'beige' => ['#d6c4a1', ['beige', 'bezh', 'krem*', 'cream', 'creme']],
        'white' => ['#ffffff', ['white', 'bel', 'bela', 'beli', 'belo', 'belu', 'belom', 'bele', 'belim', 'bijel*', 'weiss*', 'weis*', 'blanc*', 'bianc*', 'branc*', 'feher*', 'belyj', 'belyy', 'belaya', 'beloe']],
        'black' => ['#000000', ['black', 'crn*', 'schwarz*', 'negr*', 'noir*', 'nero', 'nera', 'neri', 'nere', 'preto', 'preta', 'fekete*', 'chern*']],
        'gray' => ['#64748b', ['gray', 'grey', 'siv*', 'grau*', 'gris*', 'grigi*', 'cinza*', 'szurke*', 'seryj', 'seryy', 'seraya', 'seroe', 'graphite', 'grafit*']],
        'silver' => ['#94a3b8', ['silver', 'srebr*', 'silber*', 'platin*', 'argent*', 'prata', 'prateado', 'ezust*', 'serebr*']],
    ];

    /** Concepts: name => stems ("two words" are searched as a phrase). */
    private const WORDS = [
        // colour modifiers
        'neon' => ['neon*', 'fluo*', 'electric*', 'elektri*', 'leuchtend*', 'vivid*', 'jarko', 'jarka', 'jarke', 'jarki', 'zivo', 'ziva', 'zive', 'zivi', 'knall*'],
        'pastel' => ['pastel*', 'pastell*', 'pasztel*'],
        'mod_light' => ['svetlo', 'svijetlo', 'light', 'hell', 'claro', 'clara', 'clair', 'claire', 'chiaro', 'chiara', 'vilagos', 'svetlo', 'bright', 'pale', 'blijedo', 'bledo'],
        'mod_dark' => ['tamno', 'dark', 'dunkel', 'oscuro', 'oscura', 'escuro', 'escura', 'fonce', 'foncee', 'scuro', 'scura', 'sotet', 'temno', 'deep', 'duboko'],

        // whole look
        'dark' => ['tamn*', 'dark', 'darkmode', 'dunkel*', 'oscur*', 'escur*', 'sombre*', 'fonce*', 'scur*', 'sotet*', 'temn*', 'nocn*', 'night*', 'nacht*', 'noche', 'nuit', 'notte', 'noite', 'ejszak*', 'nochn*'],
        'light' => ['svetl*', 'svijetl*', 'light', 'lightmode', 'lite', 'hell', 'helle', 'hellen', 'hellem', 'helles', 'claro', 'clara', 'clair', 'claire', 'chiaro', 'chiara', 'chiari', 'chiare', 'vilagos*', 'dnevn*', 'daylight*', 'tagmodus', 'nappal*', 'svetlaya', 'svetlyj', 'svetlyy'],
        'darker' => ['tamnij*', 'tamnije', 'darker', 'dunkler*', 'mas oscur*', 'plus sombre', 'plus fonce*', 'piu scur*', 'mais escur*', 'sotetebb*', 'temnee', 'potamn*', 'zatamn*', 'darken'],
        'lighter' => ['svetlij*', 'svjetlij*', 'svijetlij*', 'lighter', 'brighter', 'heller*', 'mas clar*', 'plus clair*', 'piu chiar*', 'mais clar*', 'vilagosabb*', 'svetlee', 'posvetl*', 'posvijetl*', 'lighten', 'brighten'],
        'theme' => ['tem*', 'theme*', 'thema*', 'look*', 'izgled*', 'stil*', 'style*', 'design*', 'dizajn*', 'panel*', 'palet*', 'farbschema*', 'aspect*', 'aspetto', 'aparenc*', 'kinezet*', 'oformlen*', 'sve', 'everything', 'alles', 'todo', 'tout', 'tutto', 'tudo', 'minden*', 'vse', 'ceo', 'cijel*', 'celu', 'cela', 'cel'],

        // targets
        't_primary' => ['primar*', 'glavn*', 'main', 'haupt*', 'principal*', 'button*', 'dugm*', 'knopf*', 'knoepf*', 'knopfe', 'boton*', 'bouton*', 'pulsant*', 'botao', 'botoes', 'gomb*', 'knopk*', 'brand*'],
        't_accent' => ['accent*', 'akcent*', 'akzent*', 'acento*', 'sekundar*', 'secondary', 'second', 'druga', 'drugu', 'zweit*', 'segund*', 'second*', 'masodik*', 'vtor*'],
        't_bg' => ['pozadin*', 'background*', 'bg', 'hintergrund*', 'fondo*', 'fond', 'fundo*', 'sfondo*', 'hatter*', 'fon', 'fona', 'fonu', 'pozadi*', 'wallpaper'],
        't_sidebar' => ['sidebar*', 'bocn*', 'bocni', 'meni', 'menija', 'meniju', 'menu*', 'navigac*', 'navigation*', 'seitenleiste*', 'barra lateral', 'barre laterale', 'oldalsav*', 'bokov*', 'side bar', 'nav', 'navbar'],
        't_cards' => ['kartic*', 'card*', 'karte', 'karten', 'kachel*', 'tarjet*', 'carte', 'cartes', 'schede', 'scheda', 'cartoe*', 'cartao', 'kartya*', 'kartochk*', 'box*', 'kutij*', 'blok*', 'panels'],
        't_text' => ['tekst*', 'text*', 'slov*', 'schrift', 'letra*', 'texte*', 'testo', 'szoveg*', 'betu*'],
        't_font' => ['font*', 'schriftart*', 'fuente*', 'police', 'carattere*', 'fonte', 'betutipus*', 'shrift*', 'pismo'],
        't_heading' => ['naslov*', 'heading*', 'title*', 'titl*', 'ueberschrift*', 'uberschrift*', 'titulo*', 'titre*', 'titolo*', 'cim', 'cimek', 'zagolov*'],
        't_login' => ['login*', 'prijav*', 'sign in', 'signin', 'log in', 'sign up', 'anmeld*', 'inicio de sesion', 'iniciar sesion', 'connexion', 'accesso', 'entrar', 'bejelentkez*', 'vhod*', 'auth*', 'registr*', 'logovanj*', 'ulogovanj*'],
        't_console' => ['konzol*', 'console*', 'konsol*', 'consola*'],
        't_glow' => ['sjaj*', 'glow*', 'leucht*', 'schein*', 'brillo*', 'lueur*', 'bagliore*', 'brilho*', 'ragyog*', 'siyan*', 'svecenj*', 'odsjaj*', 'svetlucanj*', 'svetlost*', 'svjetlost*', 'lights', 'licht*', 'luces', 'lumier*', 'luci', 'luzes', 'fenyek*', 'svechen*'],
        't_pattern' => ['uzor*', 'pattern*', 'muster*', 'patron*', 'motif*', 'motiv*', 'mintazat*', 'tekstur*', 'textur*', 'pozadinsk* uzor*'],
        't_corners' => ['ivic*', 'ugl*', 'rub*', 'corner*', 'ecke*', 'ecken', 'esquin*', 'coin*', 'angol*', 'cant*', 'sarok*', 'ugol*', 'uglov*', 'radius', 'zaobljenost*'],
        't_size' => ['velicin*', 'size*', 'groesse*', 'grosse*', 'tamano*', 'taille*', 'dimension*', 'merete*', 'razmer*'],

        // styles
        'rounded' => ['zaobljen*', 'oblin*', 'obl', 'oble', 'obli', 'round*', 'rund*', 'abgerundet*', 'redonde*', 'arrondi*', 'arrotondat*', 'arredondad*', 'kerek*', 'okrugl*', 'krugl*', 'skrugl*', 'mekan*', 'meke', 'meki'],
        'sharp' => ['ostr*', 'sharp*', 'squadr*', 'eckige*', 'spigolos*', 'ravne ivic*', 'pravi uglov*', 'kockast*', 'square*', 'eckig*', 'kantig*', 'spitz*', 'recto*', 'cuadrad*', 'carre*', 'anguleux', 'spigol*', 'quadrad*', 'szogletes*', 'pravougaon*', 'cetvrtast*', 'uglast*', 'ravn* ivic*'],
        'glass' => ['glass*', 'stakl*', 'staklen*', 'glas', 'glaser*', 'glaeser*', 'vidrio*', 'verre*', 'vetro*', 'vidro*', 'uveg*', 'steklo*', 'stekl*', 'prozir*', 'transparent*', 'provid*', 'frosted', 'milchglas*', 'blur*', 'zamuc*'],
        'outline' => ['outline*', 'obrub*', 'kontur*', 'umriss*', 'contorno*', 'bordure*', 'okvir*', 'bordered', 'linij*', 'rahm*'],
        'solid' => ['solid*', 'puna boja', 'pune', 'massiv*', 'opak*', 'opaque', 'neprozir*'],
        'minimal' => ['minimal*', 'jednostav*', 'cist', 'cista', 'ciste', 'cisto', 'cisti', 'clean*', 'simple*', 'schlicht*', 'sencill*', 'epure*', 'pulit*', 'letisztult*', 'prostoj', 'prostoy', 'calm*', 'mirn*', 'smiren*', 'ruhig*', 'tranquil*', 'nyugodt*', 'flat', 'ravn*', 'flach*', 'plano', 'plat'],
        'gaming' => ['gaming', 'gamer*', 'gejm*', 'igr*', 'game', 'games', 'spiel*', 'juego*', 'jeux', 'jeu', 'gioc*', 'jogo*', 'jatek*', 'igrov*', 'esport*', 'e sport*'],
        'business' => ['poslov*', 'profesional*', 'professional*', 'business*', 'corporat*', 'korporat*', 'firm*', 'geschaeft*', 'geschaft*', 'empresa*', 'entreprise*', 'azienda*', 'aziendal*', 'empresarial*', 'uzlet*', 'delov*', 'biznes*', 'serioz*', 'seriou*', 'ozbilj*', 'serios*'],
        'elegant' => ['elegant*', 'elegan*', 'otmen*', 'raffin*', 'sofistic*', 'classy', 'stilvoll*', 'class'],
        'modern' => ['modern*', 'savremen*', 'moderno*', 'moderne*', 'suvremen*', 'sovremen*'],
        'futuristic' => ['futur*', 'sci fi', 'scifi', 'svemir*', 'kosmo*', 'weltraum*', 'espacial*', 'spatial*'],
        'soft' => ['soft', 'nezn*', 'njezn*', 'sanft', 'suave*', 'doux', 'douce', 'morbid*', 'cute', 'slatk*', 'puhast*', 'friendly', 'prijateljsk*', 'zaigran*', 'playful'],
        'gradient' => ['gradijent*', 'gradient*', 'prelaz*', 'prelijev*', 'verlauf*', 'degrad*', 'sfumat*', 'atmenet*', 'gradiyent*', 'prelivanj*'],
        'aurora' => ['aurora*', 'polarn*', 'nordlicht*', 'aurore', 'sarki fen*', 'severn* sijan*'],

        // patterns
        'p_grid' => ['grid', 'mrez*', 'mrez', 'raster*', 'gitter*', 'cuadricul*', 'grille', 'griglia', 'grade', 'racs*', 'setk*', 'kockic*'],
        'p_dots' => ['dots', 'dot', 'tack*', 'tackic*', 'tufn*', 'punkt*', 'punto*', 'point*', 'pontok*', 'tochk*', 'pois', 'bodk*'],
        'p_hex' => ['hex*', 'heksagon*', 'sestougao*', 'sestougl*', 'sechseck*', 'hexagon*', 'saće', 'sace', 'honeycomb', 'wabe*', 'panal', 'soty'],
        'p_stars' => ['star', 'stars', 'zvezd*', 'zvijezd*', 'stern*', 'estrell*', 'etoile*', 'stell*', 'estrel*', 'csillag*', 'zvyozd*', 'zvezdn*'],
        'p_waves' => ['wave*', 'talas*', 'valovi', 'valove', 'valovit*', 'well*', 'wellen', 'olas', 'onda', 'ondas', 'onde', 'hullam*', 'voln*'],
        'p_circuit' => ['circuit*', 'strujn* kol*', 'pcb', 'schaltkreis*', 'circuito*', 'aramkor*', 'skhem*'],
        'p_diagonal' => ['diagonal*', 'dijagonal*', 'kos', 'kose', 'koso', 'stripe*', 'pruge', 'prug*', 'streifen*', 'rayas', 'rayures', 'righe', 'listras', 'csik*', 'polos*'],

        // games and named styles
        'minecraft' => ['minecraft*', 'majnkraft*', 'mc', 'creeper*'],
        'rustgame' => ['rust'],
        'gta' => ['gta', 'fivem', 'samp', 'mta', 'los santos', 'roleplay', 'rp'],
        'shooter' => ['cs', 'csgo', 'cs2', 'counter strike', 'counter', 'valorant', 'fps', 'shooter', 'pucacin*', 'arena'],
        'cyber' => ['cyber*', 'sajber*', 'kiber*', 'cyberpunk*'],
        'retro' => ['retro*', 'synthwave*', 'vapor*', 'outrun', '80s'],
        'hacker' => ['hack*', 'haker*', 'haker', 'terminal*', 'matrix*', 'matriks*'],
        'premium' => ['premium*', 'luksuz*', 'luxur*', 'luxus*', 'lujo*', 'lujos*', 'luxe*', 'lusso*', 'luxo*', 'roskos*', 'royal*', 'kraljev*', 'vip'],
        'nature' => ['priroda', 'prirod*', 'nature*', 'natur*', 'forest*', 'suma', 'sume', 'wald*', 'bosque*', 'foret', 'bosco', 'floresta', 'erdo*'],
        'ocean' => ['ocean*', 'okean*', 'sea', 'meer*', 'mar', 'mer', 'tenger*', 'voda', 'water', 'wasser', 'agua', 'eau', 'acqua'],
        'ice' => ['ice', 'leden*', 'frost*', 'eis*', 'hielo', 'glace', 'ghiaccio', 'gelo', 'jeg', 'jeges*', 'zim*', 'winter*', 'arctic*', 'arktik*', 'snow', 'sneg*', 'snijeg*', 'schnee*'],
        'fire' => ['fire', 'vatr*', 'plamen*', 'feuer*', 'fuego', 'feu', 'fuoco', 'fogo', 'tuz*', 'ogon*', 'lava', 'ember*', 'zar'],
        'sunset' => ['sunset*', 'zalazak*', 'sonnenuntergang*', 'atardecer', 'coucher', 'tramonto', 'por do sol', 'naplemente*', 'zakat*'],
        'mono' => ['mono', 'monohrom*', 'monochrom*', 'crno belo', 'crno bijelo', 'black and white', 'schwarz weiss', 'blanco y negro', 'noir et blanc', 'bianco e nero', 'fekete feher'],

        // texts and sizes
        'bigger' => ['veci', 'veca', 'vece', 'vecim', 'vecu', 'bigger', 'larger', 'groesser*', 'grosser*', 'grossere*', 'mas grande*', 'plus grand*', 'piu grand*', 'maior*', 'nagyobb*', 'krupn*', 'bolshe', 'uvecaj*', 'povecaj*', 'uvecati', 'povecati', 'enlarge', 'vergroesser*', 'increase'],
        'smaller' => ['manji', 'manja', 'manje', 'manjim', 'manju', 'smaller', 'kleiner*', 'mas pequen*', 'plus petit*', 'piu piccol*', 'menor*', 'kisebb*', 'menshe', 'umanji*', 'smanji*', 'umanjiti', 'smanjiti', 'shrink', 'verklein*', 'decrease', 'reduce'],
        'compact' => ['kompakt*', 'compact*', 'gust*', 'zbijen*', 'tesn*', 'dense', 'dicht*', 'kompakten'],
        'roomy' => ['prostran*', 'roomy', 'spacious', 'geraeumig*', 'gerauemig*', 'luftig*', 'amplio*', 'spacieux*', 'spazios*', 'espacos*', 'tagas*', 'prostorn*', 'vise prostor*', 'more space'],
        'wider' => ['siri', 'sira', 'sire', 'sirok*', 'wider', 'wide', 'breiter*', 'breit*', 'mas ancho*', 'ancho', 'plus large*', 'piu larg*', 'mais larg*', 'szelesebb*', 'shire'],
        'narrower' => ['uzi', 'uza', 'uze', 'uzak', 'uska', 'usk*', 'narrow*', 'schmal*', 'estrech*', 'etroit*', 'strett*', 'estreit*', 'keskeny*', 'uzhe'],
        'center' => ['centar*', 'centr*', 'center*', 'mitt*', 'sredin*', 'kozep*', 'centro', 'centre*'],
        'split' => ['split', 'podeljen*', 'podijeljen*', 'pola pola', 'two columns', 'dve kolone', 'geteilt*', 'dividid*', 'divise*', 'divis*', 'osztott*'],
        'floating' => ['plutaj*', 'lebde*', 'floating*', 'float', 'schwebend*', 'flotante*', 'flottant*', 'fluttu*', 'lebego*', 'odvojen*', 'separate*'],
        'attached' => ['prilepljen*', 'zalepljen*', 'zalijepljen*', 'spojen*', 'attached*', 'zalepi', 'fixed', 'fiksn*', 'befestigt*', 'pegad*', 'attache*', 'attaccat*', 'colad*', 'rogzitett*'],

        // amounts, switches, actions
        'very' => ['jako', 'veoma', 'vrlo', 'mnogo', 'previse', 'totalno', 'skroz', 'very', 'extra', 'super', 'really', 'sehr', 'total', 'muy', 'tres', 'molto', 'muito', 'nagyon', 'ochen', 'max*', 'maksimal*', 'extrem*', 'ekstrem*'],
        'little' => ['malo', 'malko', 'lagano', 'blago', 'slightly', 'little', 'bit', 'bisschen', 'etwas', 'leicht', 'poco', 'un peu', 'leggermente', 'pouco', 'kicsit', 'kisse', 'chut', 'nemnogo', 'trochu'],
        'more' => ['jac*', 'jace', 'vise', 'jos', 'more', 'stronger', 'starker*', 'staerker*', 'mehr', 'mas', 'plus', 'piu', 'mais', 'tobb*', 'erosebb*', 'silnee', 'bolshe', 'intenz*', 'pojacaj*', 'pojacati', 'boost', 'boja vise'],
        'less' => ['slabij*', 'slab*', 'manje', 'less', 'weaker', 'softer', 'weniger', 'schwacher*', 'menos', 'moins', 'meno', 'kevesebb', 'gyengebb*', 'menshe', 'slabee', 'utisaj*', 'smiri*', 'tone down', 'tise'],
        'neg' => ['bez', 'no', 'not', 'without', 'ohne', 'kein*', 'nicht', 'sin', 'sans', 'senza', 'sem', 'nelkul', 'nincs', 'ne', 'nemoj', 'nemam', 'nista', 'iskljuc*', 'ugasi*', 'ukloni*', 'makni*', 'skloni*', 'izbaci*', 'obrisi*', 'remove*', 'disable*', 'off', 'entfern*', 'deaktiv*', 'quita*', 'quitar', 'elimin*', 'enleve*', 'supprim*', 'rimuov*', 'togli*', 'tirar', 'tire', 'kikapcs*', 'torol*', 'ubrat', 'uberi', 'otkljuch*', 'vykljuch*', 'none', 'nijedan', 'nikakav*', 'apaga*', 'bez'],
        'pos' => ['ukljuc*', 'upali*', 'dodaj*', 'add', 'enable*', 'aktiv*', 'hinzu*', 'agreg*', 'anad*', 'ajout*', 'aggiung*', 'adicion*', 'bekapcs*', 'hozzaad*', 'dobav*', 'vkljuch*', 'stavi*', 'turn on', 'activa*', 'einschalt*', 'accend*'],
        'undo' => ['vrati*', 'ponisti*', 'ponist*', 'undo*', 'rueckgaengig*', 'ruckgangig*', 'deshacer*', 'deshaz*', 'annul*', 'visszavon*', 'otmen*', 'revert*', 'zurueck*', 'zuruck*', 'go back', 'como antes', 'kao pre', 'kao prije', 'kako je bilo', 'like before'],
        'reset' => ['reset*', 'resetuj*', 'resetiraj*', 'default*', 'podrazumevan*', 'zadan*', 'standard*', 'pocetn*', 'izvorn*', 'predeterminad*', 'defaut*', 'predefinit*', 'padrao', 'alapertelmez*', 'sbros*', 'fabricki', 'factory', 'werkseinstell*'],
        'random' => ['iznenadi*', 'random*', 'nasumic*', 'slucajn*', 'surprise*', 'zufall*', 'zufaellig*', 'ueberrasch*', 'uberrasch*', 'sorprend*', 'aleator*', 'hasard*', 'sorpres*', 'casual*', 'veletlen*', 'meglep*', 'sluchajn*', 'bilo sta', 'whatever', 'anything'],
        'forget' => ['zaboravi*', 'forget*', 'vergiss*', 'vergessen', 'olvida*', 'oublie*', 'dimentica*', 'esquec*', 'felejts*', 'zabud*'],
        'whatknow' => ['sta znas o meni', 'sta pamtis', 'sta si zapamtio', 'sta si naucio', 'sta volim', 'sta mi se svidja', 'koje boje volim', 'sta znas o mom ukusu', 'what do you know about me',
            'what do you remember', 'what do i like', 'what have you learned', 'what did you learn', 'was weisst du uber mich', 'was weisst du ueber mich', 'was mag ich', 'que sabes de mi',
            'que recuerdas', 'que me gusta', 'que sais tu de moi', 'qu est ce que j aime', 'cosa sai di me', 'cosa ricordi', 'cosa mi piace', 'o que voce sabe sobre mim', 'do que eu gosto',
            'mit tudsz rolam', 'mit szeretek', 'chto ty znaesh obo mne', 'chto mne nravitsja', 'my taste', 'moj ukus'],
        'like' => ['volim', 'svidja mi se', 'dopada mi se', 'obozavam', 'i like', 'i love', 'i prefer', 'ich mag', 'ich liebe', 'gefallt mir', 'gefaellt mir', 'me gusta', 'me encanta',
            'j aime', 'j adore', 'mi piace', 'adoro', 'eu gosto', 'eu amo', 'szeretem', 'imadom', 'mne nravitsja', 'ljublju', 'zapamti', 'upamti', 'remember', 'merk dir', 'recuerda',
            'retiens', 'ricorda', 'lembre', 'jegyezd meg', 'zapomni', 'omiljen*', 'favorit*', 'lieblings*', 'preferid*', 'prefere*', 'kedvenc*', 'ljubim*'],
        'dislike' => ['ne volim', 'ne svidja mi se', 'ne dopada mi se', 'mrzim', 'ne podnosim', 'i don t like', 'i dont like', 'i do not like', 'i hate', 'dislike', 'ich mag kein*',
            'ich mag nicht', 'ich hasse', 'gefallt mir nicht', 'gefaellt mir nicht', 'no me gusta', 'odio', 'je n aime pas', 'je deteste', 'non mi piace', 'nao gosto', 'eu odeio',
            'nem szeretem', 'utalom', 'ne nravitsja', 'nenavizhu', 'ruzno', 'ruzan', 'ruzna', 'ruzne', 'ugly', 'hasslich', 'haesslich', 'feo', 'moche', 'brutto', 'feio', 'ronda', 'urodlivo'],
        'taste' => ['nesto lepo', 'nesto lijepo', 'nesto sto volim', 'nesto sto bih voleo', 'nesto sto bih volio', 'sto bih voleo', 'sto bih volio', 'po mom ukusu', 'po mom', 'koju volim',
            'kako volim', 'ulepsaj*', 'uljepsaj*', 'lepse', 'ljepse', 'sredi temu', 'sredi mi temu', 'sredi panel', 'make it nice', 'make it beautiful', 'make it pretty', 'make it better', 'prettier',
            'something nice', 'something beautiful', 'something i like', 'something i love', 'what i like', 'my taste', 'my style', 'my favorite', 'my favourite', 'improve it', 'beautify',
            'mach es schon', 'mach es schoen', 'mach was schones', 'nach meinem geschmack', 'hazlo bonito', 'algo bonito', 'a mi gusto', 'rends le beau', 'quelque chose de beau', 'a mon gout',
            'rendilo bello', 'qualcosa di bello', 'secondo i miei gusti', 'deixe bonito', 'do meu gosto', 'csinald szepre', 'valami szep', 'az izlesem szerint', 'sdelaj krasivo',
            'chto to krasivoe', 'na moj vkus', 'what i would like', 'sto volim', 'kako ja volim'],
        'help' => ['help', 'pomoc*', 'pomozi', 'sta mozes', 'sta znas', 'what can you', 'hilfe', 'ayuda', 'aide', 'aiuto', 'ajuda', 'segits*', 'pomogi', 'kako', 'how'],
    ];

    /** Words that split a request into parts. */
    private const SPLIT = ['zzsplit', 'i', 'and', 'und', 'y', 'e', 'et', 'es', 'ali', 'but', 'aber', 'pero', 'ma', 'also', 'auch', 'takodje', 'pa', 'then', 'onda', 'zatim', 'dann', 'luego', 'puis', 'poi', 'depois', 'majd', 'potom', 'zatem', 'te', 'plus', 'as well as'];

    /** @var array<string, array<int, string>> concept => stems (with the colours) */
    private array $lexicon = [];

    private string $lang = 'en';

    /** @var array<string, string> current editor values */
    private array $values = [];

    /** @var array<string, string> the changes so far */
    private array $out = [];

    /** @var list<array{0: string, 1: array<string, string>}> what was done, for the answer: [phrase key, params] */
    private array $facts = [];

    private string $look = '';

    private ?ThemeAiMemory $memory = null;

    /** @var array<string, mixed>|null the first question to ask back */
    private ?array $ask = null;

    /** Only reading the taste of a sentence, nothing is changed ("I like blue"). */
    private bool $dry = false;

    private string $cssBlock = '';

    private bool $cssChanged = false;

    private bool $favUsed = false;

    public function __construct()
    {
        foreach (self::COLORS as $name => [, $stems]) {
            $this->lexicon['c_' . $name] = $stems;
        }
        foreach (self::WORDS as $name => $stems) {
            $this->lexicon[$name] = $stems;
        }
    }

    /* ------------------------------------------------------------------ entry */

    /**
     * Reads the message and answers in the format of the AI Designer ({reply, look, changes, css}), with
     * the taste tokens to learn ("learn"), quick replies ("suggest") or an action the editor does itself (undo).
     *
     * @param array<string, string> $values current (unsaved) editor values
     * @param list<string>          $last   taste tokens of the last change the administrator kept
     * @return array<string, mixed>
     */
    public function design(string $message, array $values, ?ThemeAiMemory $memory = null, array $last = []): array
    {
        $this->values = $values;
        $this->out = [];
        $this->facts = [];
        $this->look = '';
        $this->memory = $memory;
        $this->ask = null;
        $this->dry = false;
        $this->cssBlock = ThemeAi::cssBlock((string) ($values['custom_css'] ?? ''));
        $this->cssChanged = false;

        $raw = trim($message);
        [$this->lang, $sure] = self::detectLanguageScored($raw);
        // "ok", "lol", a colour code: no clue, so the language of the conversation so far.
        if ($sure < 1.0 && $memory !== null && $memory->lang() !== '') {
            $this->lang = $memory->lang();
        }
        $memory?->setLang($this->lang);
        // Commas, full stops, colons and new lines also separate the parts of a wish (not inside pasted CSS).
        $text = self::normalize(str_contains($raw, '{') ? $raw : (string) preg_replace('/[,;.!?:\n]+(?=\s|$)/u', ' zzsplit ', $raw));
        $words = self::words($text);
        $intents = ThemeAiTalk::detect($text);
        $onlyTalk = $words !== [] && ThemeAiTalk::onlyTalk($text);
        $has = fn (string $c): bool => $this->has($words, $text, $c);

        /* ---- who is it: "zovem se Marko", "my name is Anna" ---- */
        if ($memory !== null && preg_match('/(?:zovem se|ime mi je|moje ime je|my name is|call me|i am called|ich hei(?:ss|ß)e|mein name ist|me llamo|mi nombre es|je m\'appelle|mi chiamo|meu nome é|meu nome e|me chamo|a nevem|меня зовут|зови меня|зовем се|моје име је)\s+([\p{L}][\p{L}\'\-]{0,29})/iu', $raw, $m)) {
            $name = mb_convert_case($m[1], MB_CASE_TITLE, 'UTF-8');
            $memory->setName($name);

            return $this->talk('name_saved', ['name' => $name], ['memory' => true]);
        }

        /* ---- memory ---- */
        if ($has('forget') && ($memory !== null) && count($words) <= 8) {
            $memory->forget();

            return $this->talk('forgot', [], ['memory' => true]);
        }
        if ($has('whatknow') && count($words) <= 12) {
            return $this->memoryList();
        }
        $taste = $has('taste');
        $dislike = $has('dislike');
        $like = ! $dislike && ! $taste && $has('like');
        if (($like || $dislike) && $memory !== null && count($words) <= 30) {
            // "I like glass and I don't like neon": every part with its own feeling.
            $liked = [];
            $disliked = [];
            $feeling = $dislike && ! $this->has($words, $text, 'like') ? -1 : 1;
            foreach (self::parts($text) as $p) {
                $pw = self::words($p);
                if ($this->has($pw, $p, 'dislike')) {
                    $feeling = -1;
                } elseif ($this->has($pw, $p, 'like')) {
                    $feeling = 1;
                }
                $found = $this->tokensOf($p);
                if ($feeling < 0) {
                    array_push($disliked, ...$found);
                } else {
                    array_push($liked, ...$found);
                }
            }
            $tokens = array_values(array_unique(array_merge($liked, $disliked)));
            if ($tokens !== [] && $liked !== [] && $disliked !== []) {
                $memory->learn($liked, 5.0);
                $memory->learn($disliked, -5.0);
                $t = ThemeAiTalk::t($this->lang);
                $reply = str_replace('{list}', $this->labels($liked), (string) $t['remembered']) . ' ' . str_replace('{list}', $this->labels($disliked), (string) $t['remembered_dislike']);

                return $this->talk('', ['raw' => $reply], ['memory' => true]);
            }
            $dislike = $disliked !== [] || ($tokens === [] && $dislike);
            if ($tokens === []) {
                // "sviđa mi se", "ružno": about the last change.
                if ($last !== []) {
                    $memory->learn($last, $dislike ? -3.0 : 3.0);

                    return $dislike
                        ? $this->talk('remembered_dislike', ['list' => $this->labels($last)], ['memory' => true])
                        : $this->talk('compliment', [], ['memory' => true]);
                }

                return $this->talk($dislike ? 'insult' : 'remember_what');
            }
            $memory->learn($tokens, $dislike ? -5.0 : 5.0);

            return $this->talk($dislike ? 'remembered_dislike' : 'remembered', ['list' => $this->labels($tokens)], [
                'memory' => true,
                'suggest' => $dislike ? [] : [ThemeAiTalk::pick(ThemeAiTalk::t($this->lang)['suggest_taste'] ?? 'Make something I like')],
            ]);
        }

        /* ---- small talk: "ćao", "kako si", "šta radiš", "hvala" ---- */
        if ($intents !== [] && $onlyTalk) {
            if (in_array('compliment', $intents, true) && $memory !== null && $last !== []) {
                $memory->learn($last, 2.0);
            }
            if (in_array('insult', $intents, true) && $memory !== null && $last !== []) {
                $memory->learn($last, -2.0);
            }
            foreach (['who', 'doing', 'howareyou', 'canyou', 'joke', 'love', 'insult', 'thanks', 'bye', 'compliment', 'greet', 'ok'] as $i) {
                if (in_array($i, $intents, true)) {
                    return $this->talk($i, [], $i === 'canyou' || $i === 'greet' ? ['suggest' => $this->examples()] : []);
                }
            }
        }

        /* ---- whole-request actions ---- */
        if ($has('undo') && count($words) <= 6 && ThemeAiFields::quoted($raw) === null) {
            return $this->answer('undo', ['action' => 'undo']);
        }
        if ($has('reset') && count($words) <= 10 && ! $this->anyColor($words, $text) && ! $has('t_cards') && ! $has('t_sidebar')) {
            $defaults = NexoraSchema::defaults();
            foreach (array_merge(NexoraSchema::lookKeys(), ['font_heading', 'font_heading_case', 'font_heading_weight', 'font_scale', 'bg_glow_color1', 'bg_glow_color2', 'bg_glow_color3', 'auth_glow_custom', 'auth_glow_color', 'auth_form_width', 'auth_radius', 'content_width', 'power_shape', 'power_look']) as $k) {
                if (array_key_exists($k, $defaults)) {
                    $this->set($k, (string) $defaults[$k]);
                }
            }
            $this->fact('reset');

            return $this->answer('done', ['preset' => 'Default']);
        }
        if ($has('random') && count($words) <= 10) {
            $this->look = $this->randomLook();
            $this->fact('random', ['name' => $this->look]);

            return $this->answer('done');
        }

        /* ---- "make something nice", "po mom ukusu": from what it learned ---- */
        if ($taste && ! $this->anyColor($words, $text) && count($words) <= 14) {
            return $this->fromTaste();
        }

        /* ---- pasted CSS ---- */
        if (str_contains($raw, '{') && str_contains($raw, '}')) {
            $css = ThemeAiCss::handle($raw, $text, $this->cssBlock);
            if ($css !== null) {
                $this->cssBlock = $css['block'];
                $this->cssChanged = true;
                foreach ($css['facts'] as $f) {
                    $this->fact($f[0], $f[1]);
                }

                return $this->answer('done');
            }
        }

        // Hex colours written in the request ("#ff3366") are colours like any other.
        preg_match_all('/#([0-9a-f]{6}|[0-9a-f]{3})\b/i', $raw, $hexes);

        $parts = $this->mergeParts(self::parts($text));
        // A Look named in the request (or a game / theme that has one) goes first; the parts change things on top.
        $lookPart = null;
        foreach ($parts as $part) {
            if ($this->look === '' && ! self::aboutBrandName($part)) {
                $this->pickLook(self::words($part), $part);
                $lookPart = $this->look !== '' ? $part : null;
            }
        }
        $hexIndex = 0;
        $brandFollow = false;
        foreach ($parts as $part) {
            $before = count($this->out) . '|' . count($this->facts) . ($part === $lookPart ? '|look' : '');
            // The top bar / navigation bar (Theme Editor -> Sidebar) are settings, not CSS effects or the whole design.
            if (preg_match('/ (top ?bar\w*|gornj\w* trak\w*|navigation bar|navigacij\w* trak\w*|server tabs?|search ?bar|search box|pretrag\w*|server switcher|switch server|prebaciva\w*) /', ' ' . $part . ' ')) {
                // "search bar round / square": the corners of the search box.
                if (preg_match('/ (search|pretrag\w*) /', ' ' . $part . ' ') && preg_match('/ (round\w*|pill|okrugl\w*|zaobljen\w*|square\w*|sharp|ostr\w*|kvadrat\w*|cosk\w*) /', ' ' . $part . ' ', $m)) {
                    $this->set('search_radius', preg_match('/^(square|sharp|ostr|kvadrat|cosk)/', $m[1]) ? '0' : '26');
                    $this->fact('set_value', ['label' => 'Sidebar → Search Corners (px)', 'value' => $this->out['search_radius']]);
                    continue;
                }
                $this->setting(count($parts) === 1 ? $raw : $part, $part);
                continue;
            }
            // 1. CSS effects ("shadow under the cards", "hide the footer").
            $css = ThemeAiCss::handle('', $part, $this->cssBlock);
            if ($css !== null) {
                $this->cssBlock = $css['block'];
                $this->cssChanged = true;
                foreach ($css['facts'] as $f) {
                    $this->fact($f[0], $f[1]);
                }
                if ($css['exclusive']) {
                    continue;
                }
            }
            // 2. The brand name next to the logo ("ime brenda neon", "brand name font Orbitron", "initials in a circle").
            if ($this->brandName($part, $brandFollow)) {
                $brandFollow = true;
                continue;
            }
            $brandFollow = false;
            // 3. Design.
            $this->part($part, $hexes[0], $hexIndex);
            // 4. Nothing understood yet: any setting of the theme.
            if ($before === count($this->out) . '|' . count($this->facts)) {
                $this->setting(count($parts) === 1 ? $raw : $part, $part);
            }
        }

        if ($this->out === [] && $this->look === '' && ! $this->cssChanged) {
            if ($this->ask !== null) {
                return $this->answer('ask');
            }
            foreach (['who', 'doing', 'howareyou', 'canyou', 'joke', 'love', 'thanks', 'bye', 'compliment', 'greet'] as $i) {
                if (in_array($i, $intents, true)) {
                    return $this->talk($i);
                }
            }

            return $this->talk($has('help') ? 'canyou' : 'unknown', [], ['suggest' => $this->examples()]);
        }

        return $this->answer('done', [], in_array('greet', $intents, true));
    }

    /* ------------------------------------------------------------------ brand name */

    /** Is the part about the name next to the logo (not the brand colour)? Text is normalized. */
    public static function aboutBrandName(string $text): bool
    {
        $t = ' ' . $text . ' ';

        return (bool) preg_match('/ (brand|brend\w*|marke|marca|marque|logo) (name|ime\w*|naziv\w*|text\w*|tekst\w*|font\w*|title|natpis\w*|wordmark|style|stil\w*|schrift\w*|nom|nombre|nome) /', $t)
            || (bool) preg_match('/ (name|ime|imena|imenu|naziv\w*|natpis\w*|font\w*|tekst\w*|text|stil\w*|style) (of )?(the )?(brand\w*|brend\w*|sajta|site|panela|panel|hostinga|firme) /', $t)
            || (bool) preg_match('/ (site name|wordmark|logo text|inicijal\w*|initials?|brand badge|brand mark|bedz\w*|znacka brenda) /', $t)
            || (bool) preg_match('/ (umesto|umjesto|instead of|statt|en lugar del?|au lieu du) (the |a |das |el |le )?logo\w* /', $t);
    }

    /** Brand Name Style changes. $follow: the previous part was about the brand name ("ime brenda neon i velika slova"). */
    private function brandName(string $text, bool $follow): bool
    {
        $about = self::aboutBrandName($text);
        $t = ' ' . $text . ' ';
        $words = self::words($text);
        if (! $about) {
            // A follow-up part counts only when it names nothing else it could be about.
            $other = false;
            foreach (['t_primary', 't_accent', 't_bg', 't_sidebar', 't_cards', 't_login', 't_console', 't_heading', 't_pattern', 't_corners'] as $c) {
                $other = $other || $this->has($words, $text, $c);
            }
            if (! $follow || $other) {
                return false;
            }
        }
        $what = [];
        $presets = NexoraSchema::brandPresets();

        // A style by name.
        $styleWords = [
            'gaming' => '/ (gaming|gamer\w*|gejming\w*|igric\w*) /', 'esports' => '/ (e sport\w*|esport\w*|turnir\w*) /',
            'neon' => '/ (neon\w*) /', 'chrome' => '/ (chrome|hrom\w*|metal\w*|celik\w*) /',
            'retro' => '/ (retro|synthwave|80s) /', 'minimal' => '/ (minimal\w*|jednostav\w*) /',
            'elegant' => '/ (elegan\w*|luxur\w*|luksuz\w*|otmen\w*) /', 'terminal' => '/ (terminal\w*|hacker\w*|haker\w*) /',
            'outline' => '/ (outline\w*|obrub\w*|kontur\w*) /', 'pop' => '/ (3d|pop|trodimenz\w*|shadow\w*|senk\w*) /',
            'royal' => '/ (royal|kraljev\w*|zlat\w*|gold\w*) /', 'shine' => '/ (shine|shiny|presijav\w*|animira\w*|animat\w*|blistav\w*|sjaj\w*) /',
            'tech' => '/ (tech|tehno\w*|tehnolo\w*|startup) /', 'bold' => '/ (bold|debel\w*|podebljan\w*) /',
            'gradient' => '/ (gradient\w*|prelaz\w*) /', 'clean' => '/ (obican|obicno|plain|default|kao pre|standard\w*|clean) /',
        ];
        $style = null;
        foreach ($styleWords as $id => $re) {
            if (isset($presets[$id]) && preg_match($re, $t)) {
                $style = $id;
                break;
            }
        }
        if ($style !== null) {
            foreach ($presets[$style]['values'] as $k => $v) {
                $this->set($k, (string) $v);
            }
            $this->set('brand_preset', $style);
            $what[] = '"' . $presets[$style]['label'] . '"';
        }

        // Font.
        $font = $this->fontIn($text);
        if ($font !== null) {
            $this->set('brand_font', $font[0]);
            $what[] = $font[1];
        }

        // Letters.
        if (preg_match('/ (upper\w*|caps|capital\w*|velik\w* slov\w*|sve velik\w*|verzal\w*|gross\w*) /', $t)) {
            $this->set('brand_case', 'upper');
            $what[] = 'UPPERCASE';
        } elseif (preg_match('/ (lower\w*|mal\w* slov\w*|sve mal\w*) /', $t)) {
            $this->set('brand_case', 'lower');
            $what[] = 'lowercase';
        }
        if (preg_match('/ (italic\w*|kurziv\w*|kosa slova|kosim slov\w*|nakosen\w*|iskosen\w*) /', $t)) {
            $this->set('brand_italic', '1');
            $what[] = 'italic';
        }
        $size = (int) $this->current('brand_size');
        if (preg_match('/ (bigger|larger|vec\w*|krupnij\w*|grosser) /', $t)) {
            $this->set('brand_size', (string) min(160, $size + 16));
            $what[] = 'bigger';
        } elseif (preg_match('/ (smaller|manj\w*|sitnij\w*|kleiner) /', $t)) {
            $this->set('brand_size', (string) max(70, $size - 14));
            $what[] = 'smaller';
        }
        if (preg_match('/ (spaced|wide spacing|letter spacing|razmak\w*|razmaknut\w*) /', $t)) {
            $this->set('brand_spacing', (string) min(30, (int) $this->current('brand_spacing') + 12));
            $what[] = 'wider spacing';
        }

        // The badge instead of a logo.
        $icons = [
            'dragon' => 'zmaj\w*|dragon', 'crown' => 'krun\w*|crown', 'fire' => 'vatr\w*|plamen\w*|fire|flame', 'rocket' => 'raket\w*|rocket',
            'bolt' => 'munj\w*|bolt|lightning', 'shield-halved' => 'stit\w*|shield', 'gem' => 'dijamant\w*|gem|diamond', 'cloud' => 'oblak\w*|cloud',
            'leaf' => 'leaf', 'star' => 'zvezd\w*|star', 'cube' => 'kock\w*|cube', 'skull' => 'lobanj\w*|skull', 'ghost' => 'ghost',
            'gamepad' => 'dzojstik\w*|gamepad|controller|kontroler\w*', 'server' => 'server\w*', 'heart' => 'srce|heart', 'paw' => 'vuk\w*|wolf|paw|sap\w*',
        ];
        $icon = null;
        foreach ($icons as $name => $re) {
            if (preg_match('/ (' . $re . ') /', $t)) {
                $icon = $name;
                break;
            }
        }
        if (preg_match('/ (inicijal\w*|initials?) /', $t)) {
            $this->set('brand_mark', 'initials');
            $what[] = 'initials badge';
        } elseif ($icon !== null && preg_match('/ (ikon\w*|icon\w*|bedz\w*|badge|znack\w*) /', $t) || ($icon !== null && $about)) {
            $this->set('brand_mark', 'icon');
            $this->set('brand_icon', $icon);
            $what[] = 'icon badge (' . $icon . ')';
        } elseif (preg_match('/ (ikon\w*|icon\w*) /', $t)) {
            $this->set('brand_mark', 'icon');
            $what[] = 'icon badge';
        } elseif (preg_match('/ (samo ime|only (the )?name|just (the )?name|bez logo\w*|without (a |the )?logo|no logo) /', $t)) {
            $this->set('brand_mark', 'none');
            $what[] = 'only the name';
        }
        foreach (['circle' => 'krug\w*|circle|okrugl\w*', 'hexagon' => 'heksagon\w*|hexagon|sestoug\w*', 'square' => 'kvadrat\w*|square|cetvrtast\w*'] as $shape => $re) {
            if (preg_match('/ (' . $re . ') /', $t)) {
                $this->set('brand_mark_shape', $shape);
                $what[] = $shape . ' badge';
                break;
            }
        }

        // Own colours: one colour = that colour, two = a gradient between them.
        $colors = $this->colorsIn($words, $text);
        if (! $about && count($colors) === 1 && ($this->out['brand_colors'] ?? '') === 'own') {
            // "brand name red and orange": the second part is the second colour.
            $this->set('brand_color2', $colors[0]['hex']);
            if (in_array($this->current('brand_effect'), ['none', 'color', ''], true)) {
                $this->set('brand_effect', 'gradient');
            }
            $this->fact('brand_name', ['what' => '→ ' . $colors[0]['hex']]);

            return true;
        }
        // "zlatno" with the Royal style, "neon" with Neon: the colour word is the style itself, keep its colours.
        if ($style !== null && count($colors) === 1 && ($presets[$style]['values']['brand_colors'] ?? '') === 'own'
            && preg_match($styleWords[$style], ' ' . ($words[$colors[0]['index']] ?? '') . ' ')) {
            $colors = [];
        }
        if ($colors !== []) {
            $c1 = $colors[0]['hex'];
            if (isset($colors[1])) {
                $c2 = $colors[1]['hex'];
            } else {
                // One colour: a gradient into a deeper tone of it.
                [$h, $sat, $l] = self::hsl($c1);
                $c2 = self::fromHsl($h + 14, $sat, $l * 0.7);
            }
            $this->set('brand_colors', 'own');
            $this->set('brand_color1', $c1);
            $this->set('brand_color2', $c2);
            if (in_array($this->current('brand_effect'), ['none', ''], true)) {
                $this->set('brand_effect', count($colors) > 1 ? 'gradient' : 'color');
            }
            $what[] = 'colours ' . $c1 . (count($colors) > 1 ? ' → ' . $c2 : '');
        } elseif (preg_match('/ (theme colou?rs?|boje teme|kao tema) /', $t)) {
            $this->set('brand_colors', 'theme');
            $what[] = 'theme colours';
        }

        if ($what === []) {
            return false;
        }
        $this->fact('brand_name', ['what' => implode(', ', $what)]);

        return true;
    }

    /* ------------------------------------------------------------------ any setting */

    /** A part that is not about design: find the setting among all of the theme's settings. */
    private function setting(string $raw, string $part): void
    {
        $colors = $this->colorsIn(self::words($part), $part);
        $hex = $colors[0]['hex'] ?? (preg_match('/#([0-9a-f]{6}|[0-9a-f]{3})\b/i', $raw, $m) ? self::hex6($m[0]) : null);
        $current = array_merge($this->values, $this->out);
        $r = ThemeAiFields::resolve($raw, $current, $hex, $this->lang, $part);
        if ($r['status'] === 'set') {
            $key = (string) $r['key'];
            $value = (string) $r['value'];
            $this->set($key, $value);
            $field = ThemeAiFields::catalog()[$key]['field'] ?? [];
            if (($field['type'] ?? '') === 'toggle') {
                $this->fact($value === '1' ? 'set_on' : 'set_off', ['label' => (string) $r['label']]);
            } else {
                $shown = $value;
                $opts = (array) ($field['options'] ?? []);
                if (isset($opts[$value]) && is_string($opts[$value])) {
                    $shown = $opts[$value];
                }
                $shown = mb_strlen($shown) > 48 ? mb_substr($shown, 0, 47) . '…' : $shown;
                $this->fact('set_value', ['label' => (string) $r['label'], 'value' => in_array($field['type'] ?? '', ['text', 'textarea'], true) ? '"' . $shown . '"' : $shown]);
            }
        } elseif ($r['status'] === 'ask' && $this->ask === null) {
            $this->ask = $r + ['raw' => $raw];
        }
    }

    /* ------------------------------------------------------------------ taste */

    /** "make something nice": the favourites it learned, as one wish. */
    private function fromTaste(): array
    {
        $m = $this->memory;
        $wish = [];
        $color = $m?->favourite('color', 2.0);
        if ($color !== null && isset(self::COLORS[$color])) {
            $wish[] = $color . ' theme';
        }
        $mode = $m?->favourite('mode', 2.0);
        if ($mode !== null) {
            $wish[] = $mode;
        }
        $corners = $m?->favourite('corners', 2.0);
        if ($corners !== null) {
            $wish[] = $corners === 'sharp' ? 'sharp corners' : 'rounded corners';
        }
        $style = $m?->favourite('style', 2.0);
        if ($style !== null) {
            $wish[] = $style;
        }
        $pattern = $m?->favourite('pattern', 2.0);
        if ($pattern !== null) {
            $wish[] = $pattern === 'none' ? 'no pattern' : $pattern . ' pattern';
        }
        $glow = $m?->favourite('glow', 2.0);
        if ($glow !== null) {
            $wish[] = $glow === 'off' ? 'no glow' : 'more glow';
        }
        $look = $m?->favourite('look', 3.0);
        if ($wish === [] && $look === null) {
            $this->look = $this->randomLook();
            $this->fact('look', ['name' => $this->look]);

            return $this->answer('done', ['prefix' => 'taste_new']);
        }
        if ($look !== null && $color === null && isset(NexoraSchema::looks()[$look])) {
            $this->look = $look;
            $this->fact('look', ['name' => $look]);
        }
        $lang = $this->lang;
        $this->lang = 'en';
        $text = self::normalize(implode(' zzsplit ', $wish));
        $index = 0;
        foreach ($this->mergeParts(self::parts($text)) as $part) {
            $this->part($part, [], $index);
        }
        $this->lang = $lang;
        $font = $m?->favourite('font', 3.0);
        if ($font !== null) {
            foreach (Fonts::catalog() as $key => $f) {
                if (strcasecmp((string) $f['label'], $font) === 0) {
                    $this->set('font', (string) $key);
                    $this->fact('font', ['name' => (string) $f['label']]);
                }
            }
        }

        return $this->answer('done', ['prefix' => 'taste']);
    }

    /** A Look for "surprise me": never one the administrator disliked, now and then one they liked. */
    private function randomLook(): string
    {
        $current = (string) ($this->values['look_preset'] ?? '');
        $looks = array_values(array_filter(array_keys(NexoraSchema::looks()), fn (string $n): bool => $n !== $current
            && ($this->memory === null || $this->memory->score('look:' . $n) > -1.5)));
        if ($this->memory !== null && random_int(0, 2) === 0) {
            $liked = array_values(array_filter($looks, fn (string $n): bool => $this->memory->score('look:' . $n) >= 2));
            if ($liked !== []) {
                return $liked[random_int(0, count($liked) - 1)];
            }
        }

        return $looks[random_int(0, max(0, count($looks) - 1))] ?? 'Nitro Hosting';
    }

    /** The taste tokens of a sentence ("I like blue and rounded corners") without changing anything. @return list<string> */
    private function tokensOf(string $text): array
    {
        $saved = [$this->out, $this->facts, $this->look];
        $this->dry = true;
        $this->out = [];
        $this->facts = [];
        $this->look = '';
        $parts = $this->mergeParts(self::parts($text));
        foreach ($parts as $part) {
            if ($this->look === '') {
                $this->pickLook(self::words($part), $part);
            }
        }
        $i = 0;
        foreach ($parts as $part) {
            $this->part($part, [], $i);
            if ($this->has(self::words($part), $part, 'neon')) {
                $this->facts[] = ['style_neon', []];
            }
            // "I don't like the animated background": a CSS effect.
            foreach (ThemeAiCss::handle('', $part, '')['facts'] ?? [] as $f) {
                if ($f[0] === 'css_added') {
                    $this->facts[] = $f;
                }
            }
            // A colour alone ("volim plavu") is a liked colour.
            foreach ($this->colorsIn(self::words($part), $part) as $c) {
                $this->facts[] = ['color_primary', ['hex' => self::COLORS[$c['name']][0] ?? $c['hex']]];
            }
        }
        $tokens = $this->learnTokens();
        [$this->out, $this->facts, $this->look] = $saved;
        $this->dry = false;

        return $tokens;
    }

    /** What a change says about taste: colour:blue, corners:round, style:glass, look:Vercel ... @return list<string> */
    private function learnTokens(): array
    {
        $map = [
            'mode_dark' => 'mode:dark', 'mode_light' => 'mode:light', 'rounded' => 'corners:round', 'sharp' => 'corners:sharp', 'glass' => 'style:glass',
            'glass_sidebar' => 'style:glass', 'glass_login' => 'style:glass', 'outline' => 'style:outline', 'glow_on' => 'glow:on', 'glow_more' => 'glow:on',
            'glow_off' => 'glow:off', 'glow_less' => 'glow:off', 'aurora' => 'style:aurora', 'gradient' => 'style:gradient', 'pattern_off' => 'pattern:none',
            'style_minimal' => 'style:minimal', 'minimal_sidebar' => 'style:minimal', 'minimal_login' => 'style:minimal', 'minimal_console' => 'style:minimal',
            'style_gaming' => 'style:gaming', 'style_business' => 'style:business', 'style_elegant' => 'style:elegant', 'style_modern' => 'style:modern',
            'style_futuristic' => 'style:futuristic', 'style_soft' => 'style:soft', 'neutral_black' => 'color:black', 'neutral_gray' => 'color:gray',
            'bigger' => 'size:bigger', 'smaller' => 'size:smaller', 'compact' => 'menu:compact', 'roomy' => 'menu:roomy', 'style_neon' => 'style:neon',
        ];
        $out = [];
        foreach ($this->facts as [$key, $params]) {
            if (isset($map[$key])) {
                $out[] = $map[$key];
            } elseif (in_array($key, ['color_primary', 'color_accent'], true) && isset($params['hex'])) {
                $out[] = 'color:' . self::nearestColor($params['hex']);
            } elseif ($key === 'pattern' && isset($params['name'])) {
                $out[] = 'pattern:' . $params['name'];
            } elseif (in_array($key, ['look', 'random'], true) && isset($params['name'])) {
                $out[] = 'look:' . $params['name'];
            } elseif ($key === 'font' && isset($params['name'])) {
                $out[] = 'font:' . $params['name'];
            } elseif ($key === 'css_added' && isset($params['name'])) {
                $out[] = 'css:' . $params['name'];
            }
        }

        return array_values(array_unique($out));
    }

    /** The name of the colour closest to a hex ("#e5484d" → red). */
    public static function nearestColor(string $hex): string
    {
        [$h, $s, $l] = self::hsl($hex);
        if ($s < .12 || $l > .93 || $l < .07) {
            return $l > .8 ? 'white' : ($l < .15 ? 'black' : 'gray');
        }
        $best = 'blue';
        $bestD = INF;
        foreach (self::COLORS as $name => [$c]) {
            if (in_array($name, ['white', 'black', 'gray', 'silver', 'beige'], true)) {
                continue;
            }
            [$ch, $cs, $cl] = self::hsl($c);
            $dh = min(abs($h - $ch), 360 - abs($h - $ch)) / 180;
            $d = $dh * 3 + abs($s - $cs) * .6 + abs($l - $cl) * 1.2;
            if ($d < $bestD) {
                $bestD = $d;
                $best = $name;
            }
        }

        return $best;
    }

    /** Readable names of taste tokens, in the answer's language. @param list<string> $tokens */
    private function labels(array $tokens): string
    {
        $t = ThemeAiLocalText::for($this->lang);
        $talk = ThemeAiTalk::t($this->lang);
        $out = [];
        foreach ($tokens as $token) {
            [$kind, $v] = array_pad(explode(':', $token, 2), 2, '');
            $label = match ($kind) {
                'color' => (string) ($talk['colors'][$v] ?? $v),
                'corners' => (string) ($t['facts'][$v === 'sharp' ? 'sharp' : 'rounded'] ?? $v),
                'mode' => (string) ($t['facts']['mode_' . $v] ?? $v),
                'style' => $v === 'neon' ? 'neon' : (string) ($t['facts'][in_array($v, ['glass', 'outline', 'aurora', 'gradient'], true) ? $v : 'style_' . $v] ?? $v),
                'glow' => (string) ($t['facts']['glow_' . ($v === 'off' ? 'off' : 'on')] ?? $v),
                'pattern' => $v === 'none' ? (string) $t['facts']['pattern_off'] : str_replace('{name}', (string) ($t['patterns'][$v] ?? $v), (string) $t['facts']['pattern']),
                'look' => str_replace('{name}', $v, (string) $t['facts']['look']),
                'font' => str_replace('{name}', $v, (string) $t['facts']['font']),
                'size' => (string) ($t['facts'][$v] ?? $v),
                'menu' => (string) ($t['facts'][$v] ?? $v),
                'css' => ThemeAiCss::localName($v, $this->lang),
                default => $v,
            };
            $out[] = $label;
        }
        $out = array_values(array_unique($out));

        return implode(', ', array_slice($out, 0, 8)) . (count($out) > 8 ? ' ' . $talk['and_more'] : '');
    }

    /** "what do you know about me?" */
    private function memoryList(): array
    {
        $m = $this->memory;
        $likes = $m?->tokens(true, 8) ?? [];
        $dislikes = $m?->tokens(false, 5) ?? [];
        if ($likes === [] && $dislikes === []) {
            return $this->talk('memory_empty');
        }
        $talk = ThemeAiTalk::t($this->lang);
        $reply = $likes !== [] ? str_replace('{likes}', $this->labels($likes), (string) $talk['memory_list']) : '';
        if ($dislikes !== []) {
            $reply .= str_replace('{list}', $this->labels($dislikes), (string) $talk['memory_dislikes']);
        }

        return $this->talk('', ['raw' => trim($reply)], ['suggest' => [ThemeAiTalk::pick($talk['suggest_taste'] ?? 'Make something I like')]]);
    }

    /** @return list<string> quick replies to click */
    private function examples(): array
    {
        $t = ThemeAiTalk::t($this->lang);

        return array_slice((array) ($t['examples'] ?? []), 0, 4);
    }

    /* ------------------------------------------------------------------ one part of the request */

    /** @param list<string> $hexes */
    private function part(string $text, array $hexes, int &$hexIndex): void
    {
        $words = self::words($text);
        if ($words === []) {
            return;
        }
        $has = fn (string $c): bool => $this->has($words, $text, $c);
        // Portuguese "no" / Italian "ne" are "in the" / "of it", not "no".
        $negWords = in_array($this->lang, ['pt', 'it'], true) ? array_values(array_diff($words, ['no', 'ne'])) : $words;
        $neg = $this->has($negWords, $text, 'neg') && ! $has('pos');
        $very = $has('very');
        $little = $has('little');

        // Where it goes.
        $targets = [];
        foreach (['t_primary' => 'primary', 't_accent' => 'accent', 't_bg' => 'bg', 't_sidebar' => 'sidebar', 't_cards' => 'cards', 't_login' => 'login', 't_console' => 'console', 't_glow' => 'glow', 't_heading' => 'heading', 't_font' => 'font', 't_text' => 'text', 't_pattern' => 'pattern', 't_corners' => 'corners'] as $c => $t) {
            if ($has($c)) {
                $targets[] = $t;
            }
        }
        $target = static fn (string $t): bool => in_array($t, $targets, true);

        // The colours of this part: "black and gold", "red with blue accent".
        $colors = $this->colorsIn($words, $text);
        $color = $colors[0] ?? null;
        $second = $colors[1] ?? null;
        $isNeutral = static fn (?array $c): bool => $c !== null && in_array($c['name'], ['black', 'white', 'gray', 'silver'], true);
        if ($second !== null && $isNeutral($color) && ! $isNeutral($second)) {
            [$color, $second] = [$second, $color];
        }
        if ($color === null && preg_match('/#([0-9a-f]{6}|[0-9a-f]{3})\b/i', $text) && isset($hexes[$hexIndex])) {
            $color = ['name' => 'custom', 'hex' => self::hex6($hexes[$hexIndex++]), 'shaded' => '', 'neon' => false];
        }
        $wholeTheme = $has('theme');
        // "make a dark theme" with no colour: their favourite colour, when they have one.
        if ($color === null && $wholeTheme && ($has('dark') || $has('light')) && ! $has('darker') && ! $has('lighter') && ! $this->dry && $this->memory !== null) {
            $fav = $this->memory->favourite('color', 3.0);
            if ($fav !== null && isset(self::COLORS[$fav]) && ! in_array($fav, ['black', 'white', 'gray', 'silver'], true)) {
                $color = ['name' => $fav, 'hex' => self::COLORS[$fav][0], 'shaded' => '', 'neon' => false, 'index' => 0];
                $this->fact('fav_color', ['hex' => self::COLORS[$fav][0]]);
                $this->favUsed = true;
            }
        }

        // Mode words that are not a colour shade ("tamna tema", "light mode", "dunkel").
        $darker = $has('darker');
        $lighter = $has('lighter');
        $modeDark = ! $darker && ! $lighter && $has('dark') && ! ($color !== null && $color['shaded'] === 'dark');
        $modeLight = ! $darker && ! $lighter && ! $modeDark && $has('light') && ! ($color !== null && $color['shaded'] === 'light');

        /* ---- colours ---- */
        if ($color !== null) {
            $hex = $color['hex'];
            $name = $color['name'];
            if ($neg) {
                // "without red": nothing to do with a colour.
            } elseif ($target('sidebar') && ! $target('bg')) {
                $this->set('sb_active_custom', '1');
                $this->set('sb_active_color', $hex);
                $this->set('sb_active_color2', self::shiftHue($hex, 40));
                $this->fact('color_sidebar', ['hex' => $hex]);
            } elseif ($target('login')) {
                $this->set('auth_glow', '1');
                $this->set('auth_glow_custom', '1');
                $this->set('auth_glow_color', $hex);
                $this->fact('color_login', ['hex' => $hex]);
            } elseif ($target('glow')) {
                $this->set('glass_glow', '1');
                $this->set('bg_glow_theme', '0');
                $this->set('bg_glow_color1', $hex);
                $this->set('bg_glow_color2', self::shiftHue($hex, 35));
                $this->set('bg_glow_color3', self::shiftHue($hex, -35));
                $this->fact('color_glow', ['hex' => $hex]);
            } elseif ($target('accent') && ! $target('primary') && ($second === null || $isNeutral($second))) {
                $this->set('color_accent', $hex);
                $this->fact('color_accent', ['hex' => $hex]);
            } elseif ($target('bg')) {
                $this->background($hex, $name);
            } elseif ($target('cards')) {
                [$h, $s] = self::hsl($hex);
                $this->set('color_card', self::fromHsl($h, min($s, .55) * .7, .085));
                $this->set('color_popover', self::fromHsl($h, min($s, .55) * .6, .12));
                $this->set('light_card', $name === 'white' ? '#ffffff' : self::fromHsl($h, min($s, .7), .975));
                $this->fact('color_cards', ['hex' => $hex]);
            } elseif ($target('text') && ! $target('font') && ! $has('bigger') && ! $has('smaller')) {
                [$h, $s] = self::hsl($hex);
                $this->set('color_foreground', $name === 'white' ? '#f5f5f7' : self::fromHsl($h, min($s, .7), .9));
                $this->set('color_muted', self::fromHsl($h, min($s, .35) * .6, .64));
                $this->fact('color_text', ['hex' => $hex]);
            } elseif (in_array($name, ['black', 'white', 'gray', 'silver'], true) && ! $target('primary')) {
                // "black theme", "white panel", "grey": a neutral palette, not a black button.
                $this->neutral($name, $modeLight);
            } else {
                $this->brand($hex, $name, ($wholeTheme || $modeDark || $modeLight || $color['neon']) && ! $isNeutral($second));
                if ($color['neon']) {
                    $this->set('glass_glow', '1');
                    $this->set('bg_glow_strength', '120');
                    $this->set('sb_active_style', 'glow');
                    $this->set('sb_active_glow', '90');
                    $this->set('auth_button_glow', '1');
                }
            }
        }

        // The second colour: a neutral one makes the surfaces, a coloured one is the accent.
        if ($second !== null && ! $neg && ! $isNeutral($color)) {
            if ($isNeutral($second)) {
                $this->neutral($second['name'], $modeLight);
            } elseif (! $target('sidebar') && ! $target('login') && ! $target('glow')) {
                $this->set('color_accent', $second['hex']);
                $this->fact('color_accent', ['hex' => $second['hex']]);
            }
        }
        if ($color !== null && $has('aurora') && ! $neg) {
            $this->set('bg_glow_theme', '0');
            $this->set('bg_glow_color1', $color['hex']);
            $this->set('bg_glow_color2', self::shiftHue($color['hex'], 40));
            $this->set('bg_glow_color3', self::shiftHue($color['hex'], -40));
        }

        /* ---- dark / light ---- */
        if ($modeDark && ! $neg) {
            $this->set('default_mode', 'dark');
            $this->fact('mode_dark');
        } elseif ($modeLight && ! $neg) {
            $this->set('default_mode', 'light');
            $this->fact('mode_light');
        }
        if ($darker || $lighter) {
            $this->shade($darker ? -1 : 1, $very ? 2.0 : ($little ? .5 : 1.0), $target('cards') ? 'cards' : ($target('bg') ? 'bg' : ($target('sidebar') ? 'cards' : 'all')));
        }

        /* ---- corners ---- */
        $number = preg_match('/\b(\d{1,2})\s*(px)?\b/', $text, $m) ? (int) $m[1] : null;
        if ($has('rounded') || $has('sharp') || ($target('corners') && $number !== null)) {
            $sharp = $has('sharp') || ($has('rounded') && $neg);
            $this->corners($sharp ? 'sharp' : 'round', $very, $little, $number !== null && $target('corners') ? $number : null, $targets);
        }

        /* ---- cards & glass ---- */
        if ($has('glass')) {
            if ($neg) {
                $this->set('cards_style', 'solid');
                $this->set('sb_bg', 'theme');
                $this->fact('solid');
            } else {
                $cards = $target('cards') && ! $target('login');
                $only = $target('sidebar') || $target('login') || $cards;
                if (! $only || $cards) {
                    $this->set('cards_style', 'glass');
                    $this->set('glass_blur', $very ? '28' : '18');
                    $this->set('glass_opacity', $very ? '30' : '45');
                    $this->set('glass_glow', '1');
                    $this->fact('glass');
                }
                if (! $only || $target('sidebar')) {
                    $this->set('sb_bg', 'glass');
                    $this->fact('glass_sidebar');
                }
                if (! $only || $target('login')) {
                    $this->set('auth_form_style', 'glass');
                    $this->fact('glass_login');
                }
            }
        }
        if ($has('outline') && ! $neg) {
            $this->set('cards_style', 'outline');
            if ($target('sidebar')) {
                $this->set('sb_bg', 'outline');
            }
            $this->fact('outline');
        }
        if ($has('solid') && ! $neg && ! $has('glass')) {
            $this->set('cards_style', 'solid');
            $this->fact('solid');
        }

        /* ---- glow ---- */
        if ($target('glow') && $color === null) {
            $this->glow($neg, $has('more'), $has('less'), $very, $targets);
        }
        if ($has('aurora') && ! $neg) {
            $this->set('glass_glow', '1');
            $this->set('bg_glow_style', 'aurora');
            $this->fact('aurora');
        }
        if ($has('gradient') && ! $neg) {
            $this->set('sb_active_style', 'gradient');
            if ($target('login')) {
                $this->set('auth_background', 'gradient');
            }
            if ($target('sidebar') || $wholeTheme) {
                $this->set('sb_bg', 'gradient');
            }
            $this->fact('gradient');
        }

        /* ---- background pattern ---- */
        $pattern = null;
        foreach (['p_grid' => 'grid', 'p_dots' => 'dots', 'p_hex' => 'hex', 'p_stars' => 'stars', 'p_waves' => 'waves', 'p_circuit' => 'circuit', 'p_diagonal' => 'diagonal'] as $c => $p) {
            if ($has($c)) {
                $pattern = $p;
                break;
            }
        }
        if ($pattern !== null && ! $neg && ($target('pattern') || $target('bg') || count($words) <= 6 || $has('pos'))) {
            $this->set('bg_pattern', $pattern);
            $this->set('bg_pattern_opacity', $very ? '14' : ($little ? '5' : (string) max(8, (int) $this->current('bg_pattern_opacity'))));
            $this->fact('pattern', ['name' => $pattern]);
        } elseif (($target('pattern') || $pattern !== null) && $neg) {
            $this->set('bg_pattern', 'none');
            $this->fact('pattern_off');
        } elseif ($target('pattern') && ($has('more') || $has('less'))) {
            $op = (int) $this->current('bg_pattern_opacity');
            $this->set('bg_pattern_opacity', (string) max(2, min(40, $op + ($has('more') ? 6 : -4))));
            $this->fact($has('more') ? 'pattern_more' : 'pattern_less');
        }

        /* ---- styles ---- */
        if ($has('minimal') && ! $neg) {
            $this->minimal($target('console'), $target('login'), $target('sidebar'));
        }
        if ($has('gaming') && ! $neg && $this->look === '') {
            $this->style('gaming', ['font' => 'exo2', 'font_heading' => 'orbitron', 'font_heading_case' => 'upper', 'radius' => '4', 'sb_item_radius' => '6', 'sb_active_style' => 'glow', 'sb_active_glow' => '80', 'sb_edge' => 'glow', 'glass_glow' => '1', 'bg_pattern' => 'circuit', 'power_look' => 'gradient']);
        }
        if ($has('business') && ! $neg) {
            $this->style('business', ['font' => 'inter', 'font_heading' => 'same', 'font_heading_case' => 'normal', 'radius' => '8', 'sb_item_radius' => '8', 'sb_active_style' => 'soft', 'sb_edge' => 'line', 'bg_glow_strength' => '35', 'bg_pattern' => 'none', 'cards_style' => 'solid', 'power_look' => 'soft', 'promo_art' => '0']);
        }
        if ($has('elegant') && ! $neg) {
            $this->style('elegant', ['font' => 'manrope', 'font_heading' => 'sora', 'font_heading_weight' => '600', 'radius' => '14', 'sb_active_style' => 'soft', 'bg_glow_style' => 'aurora', 'bg_glow_strength' => '55', 'bg_pattern' => 'none', 'auth_layout' => 'float']);
        }
        if ($has('modern') && ! $neg && ! $has('elegant')) {
            $this->style('modern', ['font' => 'geist', 'font_heading' => 'same', 'radius' => '12', 'sb_active_style' => 'soft', 'sb_icons' => 'tinted', 'sb_user' => 'card', 'power_look' => 'soft']);
        }
        if ($has('futuristic') && ! $neg) {
            $this->style('futuristic', ['font' => 'oxanium', 'font_heading' => 'orbitron', 'font_heading_case' => 'wide', 'sb_edge' => 'glow', 'sb_active_style' => 'glow', 'bg_pattern' => 'stars', 'glass_glow' => '1', 'bg_glow_style' => 'aurora']);
        }
        if ($has('soft') && ! $neg) {
            $this->style('soft', ['font' => 'nunito', 'radius' => '20', 'sidebar_radius' => '26', 'sb_item_radius' => '14', 'auth_radius' => '32', 'power_shape' => 'pill', 'sb_active_style' => 'soft', 'bg_glow_strength' => '55']);
        }
        if ($has('pastel') && $color === null && ! $neg) {
            $this->brand('#f9a8d4', 'pink', true, true);
        }

        /* ---- fonts ---- */
        $font = $this->fontIn($text);
        if ($font !== null && ! $neg) {
            $key = $target('heading') ? 'font_heading' : ($target('console') ? 'con_font' : 'font');
            $this->set($key, $font[0]);
            $this->fact($key === 'font_heading' ? 'font_heading' : 'font', ['name' => $font[1]]);
        }

        /* ---- sizes and layout ---- */
        $sizeContext = $target('text') || $target('font') || $target('size') || $target('heading') || $target('sidebar') || $wholeTheme;
        if ($has('bigger') && $sizeContext) {
            if ($target('sidebar') && ! $target('text')) {
                $this->set('sb_font_size', (string) min(16, (float) $this->current('sb_font_size') + 1));
                $this->set('sb_density', 'roomy');
            } else {
                $this->set('font_scale', (string) min(115, (int) $this->current('font_scale') + ($very ? 12 : ($little ? 4 : 7))));
            }
            $this->fact('bigger');
        } elseif ($has('smaller') && $sizeContext && ! $target('glow')) {
            if ($target('sidebar') && ! $target('text')) {
                $this->set('sb_font_size', (string) max(12, (float) $this->current('sb_font_size') - 1));
                $this->set('sb_density', 'compact');
            } else {
                $this->set('font_scale', (string) max(85, (int) $this->current('font_scale') - ($very ? 12 : ($little ? 4 : 7))));
            }
            $this->fact('smaller');
        }
        if ($has('compact') && ! $neg) {
            $this->set('sb_density', 'compact');
            $this->fact('compact');
        } elseif ($has('roomy') && ! $neg) {
            $this->set('sb_density', 'roomy');
            $this->fact('roomy');
        }
        if ($has('wider') || $has('narrower')) {
            if ($target('sidebar')) {
                $this->set('sb_width', $has('wider') ? ($very ? '300' : '276') : ($very ? '210' : '226'));
                $this->fact($has('wider') ? 'sb_wide' : 'sb_narrow');
            } elseif ($target('login')) {
                $this->set('auth_form_width', $has('wider') ? '520' : '380');
                $this->fact($has('wider') ? 'wider' : 'narrower');
            } else {
                $this->set('content_width', $has('wider') ? ($very ? '1700' : '1480') : '1100');
                $this->fact($has('wider') ? 'wider' : 'narrower');
            }
        }
        if ($target('login') && $has('center')) {
            $this->set('auth_layout', 'center');
            $this->fact('login_center');
        } elseif ($target('login') && $has('split')) {
            $this->set('auth_layout', 'split');
            $this->fact('login_split');
        }
        if ($has('floating') && ($target('sidebar') || $target('login'))) {
            if ($target('login')) {
                $this->set('auth_layout', 'float');
                $this->fact('login_float');
            } else {
                $this->set('sidebar_style', 'floating');
                $this->fact('sb_floating');
            }
        } elseif ($has('attached') && $target('sidebar')) {
            $this->set('sidebar_style', 'attached');
            $this->fact('sb_attached');
        }
    }

    /* ------------------------------------------------------------------ building blocks */

    /** A brand colour: primary, a matching accent, the sidebar highlight follows; with $surfaces also the backgrounds. */
    private function brand(string $hex, string $name, bool $surfaces, bool $pastel = false): void
    {
        [$h, $s, $l] = self::hsl($hex);
        if ($pastel) {
            $s = min($s, .7);
            $l = max($l, .78);
        }
        // A primary that works on dark and light: not too dark, not too pale.
        $l = max(.42, min(.68, $l));
        $primary = self::fromHsl($h, $s, $l);
        $accent = isset($this->out['color_accent']) ? $this->out['color_accent'] : self::fromHsl(fmod($h + 32 + 360, 360), min(1, $s * .95), min(.7, $l + .06));
        $this->set('color_primary', $primary);
        $this->set('color_accent', $accent);
        $this->set('sb_active_custom', '0');
        $this->set('bg_glow_theme', '1');
        $this->set('auth_glow_custom', '0');
        if (! $this->favUsed) {
            $this->fact('color_primary', ['hex' => $primary]);
        }

        if ($surfaces) {
            $tint = min($s, .6);
            $this->set('color_background', self::fromHsl($h, $tint * .55, .035));
            $this->set('color_card', self::fromHsl($h, $tint * .45, .065));
            $this->set('color_popover', self::fromHsl($h, $tint * .4, .1));
            $this->set('color_border', self::fromHsl($h, $tint * .35, .16));
            $this->set('color_foreground', self::fromHsl($h, .25, .955));
            $this->set('color_muted', self::fromHsl($h, .12, .64));
            $this->set('light_background', self::fromHsl($h, $tint * .5, .965));
            $this->set('light_card', '#ffffff');
            $this->set('light_popover', self::fromHsl($h, $tint * .45, .935));
            $this->set('light_border', self::fromHsl($h, $tint * .3, .87));
            $this->set('light_foreground', self::fromHsl($h, .35, .1));
            $this->set('light_muted', self::fromHsl($h, .12, .4));
            $this->fact('palette');
        }
    }

    /** Black, white, grey or silver as the whole look: neutral surfaces, the brand colour stays. */
    private function neutral(string $name, bool $light): void
    {
        if ($name === 'white' || $light) {
            $this->set('default_mode', 'light');
            $this->set('light_background', '#f6f7f9');
            $this->set('light_card', '#ffffff');
            $this->set('light_popover', '#eef0f3');
            $this->set('light_border', '#dfe2e7');
            $this->set('light_foreground', '#111318');
            $this->set('light_muted', '#5f6672');
            $this->fact('mode_light');

            return;
        }
        $dark = $name === 'black';
        $this->set('default_mode', 'dark');
        $this->set('color_background', $dark ? '#000000' : '#0d0f12');
        $this->set('color_card', $dark ? '#0a0a0b' : '#15181d');
        $this->set('color_popover', $dark ? '#121214' : '#1c2027');
        $this->set('color_border', $dark ? '#1f1f23' : '#2a2f38');
        $this->set('color_foreground', '#f2f2f4');
        $this->set('color_muted', '#8b8b96');
        if ($name === 'silver' || $name === 'gray') {
            $this->set('color_primary', $name === 'silver' ? '#cbd5e1' : '#94a3b8');
            $this->set('color_accent', '#e2e8f0');
        }
        $this->fact($dark ? 'neutral_black' : 'neutral_gray');
    }

    /** "red background": dark surfaces tinted with that colour, light mode tinted too. */
    private function background(string $hex, string $name): void
    {
        if (in_array($name, ['black', 'white', 'gray', 'silver'], true)) {
            $this->neutral($name, false);

            return;
        }
        [$h, $s] = self::hsl($hex);
        $tint = min($s, .75);
        $this->set('color_background', self::fromHsl($h, $tint * .7, .045));
        $this->set('color_card', self::fromHsl($h, $tint * .55, .08));
        $this->set('color_popover', self::fromHsl($h, $tint * .45, .115));
        $this->set('color_border', self::fromHsl($h, $tint * .4, .18));
        $this->set('light_background', self::fromHsl($h, $tint * .6, .955));
        $this->set('light_popover', self::fromHsl($h, $tint * .5, .925));
        $this->set('light_border', self::fromHsl($h, $tint * .35, .86));
        $this->fact('color_bg', ['hex' => $hex]);
    }

    /** Darker / lighter surfaces of the mode in use. */
    private function shade(int $dir, float $amount, string $what): void
    {
        $light = $this->current('default_mode') === 'light';
        $keys = $light
            ? ['bg' => ['light_background'], 'cards' => ['light_card', 'light_popover'], 'all' => ['light_background', 'light_card', 'light_popover', 'light_border']]
            : ['bg' => ['color_background'], 'cards' => ['color_card', 'color_popover'], 'all' => ['color_background', 'color_card', 'color_popover', 'color_border']];
        foreach ($keys[$what] as $k) {
            [$h, $s, $l] = self::hsl($this->current($k));
            $step = ($light ? .025 : .022) * $amount;
            $l = $dir < 0 ? max(0.0, $l - $step) : min($light ? 1.0 : .3, $l + $step);
            $this->set($k, self::fromHsl($h, $s, $l));
        }
        $this->fact($dir < 0 ? 'darker' : 'lighter');
    }

    /** @param list<string> $targets */
    private function corners(string $kind, bool $very, bool $little, ?int $number, array $targets): void
    {
        $all = array_intersect($targets, ['sidebar', 'cards', 'login', 'primary']) === [];
        $round = $kind === 'round';
        $r = $number ?? ($round ? ($very ? 22 : ($little ? 12 : 16)) : ($very ? 0 : ($little ? 6 : 3)));
        if ($all || in_array('cards', $targets, true)) {
            $this->set('radius', (string) min(24, $r));
        }
        if ($all || in_array('sidebar', $targets, true)) {
            $this->set('sidebar_radius', (string) min(32, $round ? $r + 6 : $r));
            $this->set('sb_item_radius', (string) min(20, $round ? (int) round($r * .75) : $r));
        }
        if ($all || in_array('login', $targets, true)) {
            $this->set('auth_radius', (string) min(48, $round ? $r + 12 : $r));
        }
        if ($all || in_array('primary', $targets, true)) {
            $this->set('power_shape', $round ? ($very ? 'pill' : 'rounded') : 'square');
        }
        $this->fact($number !== null ? 'radius' : ($round ? 'rounded' : 'sharp'), ['n' => (string) $r]);
    }

    /** @param list<string> $targets */
    private function glow(bool $off, bool $more, bool $less, bool $very, array $targets): void
    {
        $login = in_array('login', $targets, true);
        $sidebar = in_array('sidebar', $targets, true);
        if ($off) {
            if ($login) {
                $this->set('auth_glow', '0');
                $this->set('auth_button_glow', '0');
            } elseif ($sidebar) {
                $this->set('sb_active_glow', '0');
                $this->set('sb_edge', 'line');
            } else {
                $this->set('glass_glow', '0');
                $this->set('sb_active_glow', '0');
                $this->set('auth_card_glow', '0');
            }
            $this->fact('glow_off');

            return;
        }
        $delta = $less ? -1 : 1;
        if ($login) {
            $this->set('auth_glow', '1');
            $this->set('auth_glow_strength', (string) max(5, min(100, (int) $this->current('auth_glow_strength') + $delta * ($very ? 35 : 20))));
            if (! $less) {
                $this->set('auth_card_glow', '1');
            }
        } elseif ($sidebar) {
            $this->set('sb_active_glow', $less ? '25' : ($very ? '100' : '85'));
            if (! $less) {
                $this->set('sb_edge', 'glow');
            }
        } else {
            $this->set('glass_glow', '1');
            $now = (int) $this->current('bg_glow_strength');
            $this->set('bg_glow_strength', (string) max(10, min(250, $now + $delta * ($very ? 80 : 40))));
        }
        $this->fact($less ? 'glow_less' : ($more ? 'glow_more' : 'glow_on'));
    }

    private function minimal(bool $console, bool $login, bool $sidebar): void
    {
        if ($console) {
            foreach (['con_head_style' => 'minimal', 'con_address_style' => 'minimal', 'con_card_style' => 'minimal'] as $k => $v) {
                $this->set($k, $v);
            }
            $this->fact('minimal_console');

            return;
        }
        if ($login) {
            $this->set('auth_layout', 'minimal');
            $this->set('auth_glow', '0');
            $this->fact('minimal_login');

            return;
        }
        if ($sidebar) {
            $this->set('sb_active_style', 'soft');
            $this->set('sb_icons', 'plain');
            $this->set('sb_edge', 'line');
            $this->set('sb_titles', 'plain');
            $this->fact('minimal_sidebar');

            return;
        }
        $this->style('minimal', ['glass_glow' => '0', 'bg_pattern' => 'none', 'cards_style' => 'outline', 'cards_hover' => '0', 'sb_active_style' => 'soft', 'sb_edge' => 'line', 'sb_icons' => 'plain', 'promo_pattern' => '0', 'promo_art' => '0', 'card_status_glow' => '0', 'sb_active_glow' => '0']);
    }

    /** @param array<string, string> $values */
    private function style(string $name, array $values): void
    {
        foreach ($values as $k => $v) {
            $this->set($k, $v);
        }
        $this->fact('style_' . $name);
    }

    /** Looks by name, and themes / games that have a Look. */
    private function pickLook(array $words, string $text): void
    {
        $looks = NexoraSchema::looks();
        // 1. A Look named in the request ("Glass Aurora", "nordic", "blood moon").
        $best = '';
        $bestLen = 0;
        foreach (array_keys($looks) as $name) {
            $n = self::normalize($name);
            if (str_contains(' ' . $text . ' ', ' ' . $n . ' ') && strlen($n) > $bestLen) {
                $best = $name;
                $bestLen = strlen($n);
            }
        }
        // 2. Games and themes.
        if ($best === '') {
            $map = [
                'minecraft' => 'Creeper Craft', 'rustgame' => 'Rust Ember', 'gta' => 'Los Santos', 'shooter' => 'Arena Red', 'cyber' => 'Neon Cyber',
                'retro' => 'Synthwave', 'hacker' => 'Terminal Green', 'premium' => 'Royal Gold', 'nature' => 'Forest Moss', 'ocean' => 'Ocean Depth',
                'ice' => 'Arctic', 'fire' => 'Rust Ember', 'sunset' => 'Sunset', 'mono' => 'Mono White',
            ];
            foreach ($map as $concept => $look) {
                if ($this->has($words, $text, $concept) && isset($looks[$look])) {
                    $best = $look;
                    break;
                }
            }
        }
        if ($best !== '' && ! ($this->has($words, $text, 'neg') && ! $this->has($words, $text, 'pos'))) {
            $this->look = $best;
            $this->fact('look', ['name' => $best]);
        }
    }

    /** @return array{0: string, 1: string}|null [font key, label] */
    private function fontIn(string $text): ?array
    {
        foreach (Fonts::catalog() as $key => $f) {
            if (in_array($key, ['default', 'system', 'mono'], true)) {
                continue;
            }
            $label = self::normalize((string) $f['label']);
            $first = explode(' ', $label)[0];
            if (str_contains(' ' . $text . ' ', ' ' . $label . ' ') || (strlen($first) >= 5 && str_contains(' ' . $text . ' ', ' ' . $first . ' ') && ! in_array($first, ['space', 'source', 'roboto', 'ubuntu', 'red', 'fira', 'plex'], true))) {
                return [$key, (string) $f['label']];
            }
        }

        return null;
    }

    /* ------------------------------------------------------------------ colours in the text */

    /** @return list<array{name: string, hex: string, shaded: string, neon: bool}> every colour of the part, in order */
    private function colorsIn(array $words, string $text): array
    {
        $out = [];
        $seen = [];
        $rest = $words;
        while (($c = $this->colorIn($rest, $text)) !== null) {
            if (! in_array($c['name'], $seen, true)) {
                $out[] = $c;
                $seen[] = $c['name'];
            }
            $i = $c['index'];
            $rest = array_slice($rest, $i + 1);
            if (count($out) >= 2 || $rest === []) {
                break;
            }
        }

        return $out;
    }

    /** @return array{name: string, hex: string, shaded: string, neon: bool, index: int}|null */
    private function colorIn(array $words, string $text): ?array
    {
        $mods = ['svetlo' => 'light', 'svijetlo' => 'light', 'tamno' => 'dark', 'hell' => 'light', 'dunkel' => 'dark', 'light' => 'light', 'dark' => 'dark', 'neon' => 'neon', 'deep' => 'dark', 'pastel' => 'pastel'];
        foreach ($words as $i => $w) {
            $name = $this->colorWord($w);
            $shade = '';
            if ($name === null) {
                // Compounds: "svetloplava", "dunkelrot", "tamnozelena", "hellblau", "neongrün".
                foreach ($mods as $prefix => $kind) {
                    if (str_starts_with($w, $prefix) && strlen($w) > strlen($prefix) + 2 && ($name = $this->colorWord(substr($w, strlen($prefix)))) !== null) {
                        $shade = $kind;
                        break;
                    }
                }
            }
            if ($name === null) {
                continue;
            }
            // A shade right before or after it ("light blue", "azul claro", "svetlo plava", "bleu foncé").
            foreach ([$words[$i - 1] ?? '', $words[$i + 1] ?? ''] as $near) {
                if ($shade !== '' || $near === '') {
                    continue;
                }
                if ($this->is($near, 'mod_light')) {
                    $shade = 'light';
                } elseif ($this->is($near, 'mod_dark')) {
                    $shade = 'dark';
                } elseif ($this->is($near, 'neon')) {
                    $shade = 'neon';
                } elseif ($this->is($near, 'pastel')) {
                    $shade = 'pastel';
                }
            }
            $hex = self::COLORS[$name][0];
            [$h, $s, $l] = self::hsl($hex);
            if ($shade === 'light') {
                $hex = self::fromHsl($h, $s, min(.8, $l + .14));
            } elseif ($shade === 'dark') {
                $hex = self::fromHsl($h, $s, max(.28, $l - .14));
            } elseif ($shade === 'neon') {
                $hex = self::fromHsl($h, 1.0, max(.5, min(.6, $l)));
            } elseif ($shade === 'pastel') {
                $hex = self::fromHsl($h, min($s, .75), .8);
            }
            if ($shade === '' && $this->has($words, $text, 'neon')) {
                $shade = 'neon';
                $hex = self::fromHsl($h, 1.0, max(.5, min(.6, $l)));
            }

            return ['name' => $name, 'hex' => $hex, 'shaded' => in_array($shade, ['light', 'dark'], true) ? $shade : '', 'neon' => $shade === 'neon', 'index' => $i];
        }

        return null;
    }

    private function colorWord(string $w): ?string
    {
        foreach (self::COLORS as $name => [, $stems]) {
            if (self::matchStems($w, $stems)) {
                return $name;
            }
        }

        return null;
    }

    private function anyColor(array $words, string $text): bool
    {
        return $this->colorIn($words, $text) !== null || preg_match('/#[0-9a-f]{3,6}\b/i', $text) === 1;
    }

    /* ------------------------------------------------------------------ matching */

    private function has(array $words, string $text, string $concept): bool
    {
        foreach ($this->lexicon[$concept] ?? [] as $stem) {
            if (str_contains($stem, ' ')) {
                $re = '/(^| )' . str_replace(['\*', ' '], ['[a-z0-9]*', ' +'], preg_quote($stem, '/')) . '( |$)/';
                if (preg_match($re, $text)) {
                    return true;
                }
                continue;
            }
            foreach ($words as $w) {
                if (self::matchStem($w, $stem)) {
                    return true;
                }
            }
        }

        return false;
    }

    private function is(string $word, string $concept): bool
    {
        return $word !== '' && self::matchStems($word, $this->lexicon[$concept] ?? []);
    }

    /** @param array<int, string> $stems */
    private static function matchStems(string $w, array $stems): bool
    {
        foreach ($stems as $stem) {
            if (! str_contains($stem, ' ') && self::matchStem($w, $stem)) {
                return true;
            }
        }

        return false;
    }

    private static function matchStem(string $w, string $stem): bool
    {
        if (str_ends_with($stem, '*')) {
            $p = substr($stem, 0, -1);

            return $p !== '' && str_starts_with($w, $p);
        }

        return $w === $stem;
    }

    /* ------------------------------------------------------------------ text helpers */

    /** Lowercase, Latin letters only (Serbian and Russian Cyrillic are transliterated), no accents. */
    public static function normalize(string $s): string
    {
        $s = mb_strtolower($s, 'UTF-8');
        $s = strtr($s, [
            // Serbian Cyrillic first (љ њ џ ђ ћ ј), then Russian.
            'љ' => 'lj', 'њ' => 'nj', 'џ' => 'dz', 'ђ' => 'dj', 'ћ' => 'c', 'ј' => 'j',
            'а' => 'a', 'б' => 'b', 'в' => 'v', 'г' => 'g', 'д' => 'd', 'е' => 'e', 'ё' => 'e', 'ж' => 'zh', 'з' => 'z', 'и' => 'i', 'й' => 'j',
            'к' => 'k', 'л' => 'l', 'м' => 'm', 'н' => 'n', 'о' => 'o', 'п' => 'p', 'р' => 'r', 'с' => 's', 'т' => 't', 'у' => 'u', 'ф' => 'f',
            'х' => 'h', 'ц' => 'c', 'ч' => 'ch', 'ш' => 'sh', 'щ' => 'sch', 'ъ' => '', 'ы' => 'y', 'ь' => '', 'э' => 'e', 'ю' => 'ju', 'я' => 'ja',
            // Latin accents.
            'č' => 'c', 'ć' => 'c', 'š' => 's', 'ž' => 'z', 'đ' => 'dj', 'ä' => 'ae', 'ö' => 'o', 'ü' => 'u', 'ß' => 'ss', 'ő' => 'o', 'ű' => 'u',
            'á' => 'a', 'à' => 'a', 'â' => 'a', 'ã' => 'a', 'å' => 'a', 'é' => 'e', 'è' => 'e', 'ê' => 'e', 'ë' => 'e', 'í' => 'i', 'ì' => 'i', 'î' => 'i', 'ï' => 'i',
            'ó' => 'o', 'ò' => 'o', 'ô' => 'o', 'õ' => 'o', 'ú' => 'u', 'ù' => 'u', 'û' => 'u', 'ñ' => 'n', 'ç' => 'c', 'ł' => 'l', 'ś' => 's', 'ź' => 'z', 'ż' => 'z',
            'ń' => 'n', 'ę' => 'e', 'ą' => 'a', 'ğ' => 'g', 'ş' => 's', 'ı' => 'i', 'ř' => 'r', 'ě' => 'e', 'ů' => 'u', 'ý' => 'y', 'œ' => 'oe', 'æ' => 'ae',
        ]);
        // Keep "#ff3366" readable for the hex check, everything else becomes words.
        $s = (string) preg_replace('/[^a-z0-9#]+/', ' ', $s);

        return trim((string) preg_replace('/\s+/', ' ', $s));
    }

    /** @return list<string> */
    private static function words(string $text): array
    {
        return array_values(array_filter(explode(' ', $text), fn (string $w): bool => $w !== '' && $w !== 'zzsplit' && ! str_starts_with($w, '#')));
    }

    /** "red sidebar and blue buttons, glass cards" → ["red sidebar", "blue buttons", "glass cards"] */
    private static function parts(string $text): array
    {
        $words = explode(' ', $text);
        $parts = [];
        $cur = [];
        foreach ($words as $w) {
            if (in_array($w, self::SPLIT, true) && $cur !== []) {
                $parts[] = implode(' ', $cur);
                $cur = [];
                continue;
            }
            $cur[] = $w;
        }
        if ($cur !== []) {
            $parts[] = implode(' ', $cur);
        }

        return $parts;
    }

    /**
     * "the background is | red", "make the sidebar | a bit wider": a part that only says WHERE is joined with
     * the next part, which says WHAT.
     *
     * @param list<string> $parts
     * @return list<string>
     */
    private function mergeParts(array $parts): array
    {
        $targets = ['t_primary', 't_accent', 't_bg', 't_sidebar', 't_cards', 't_text', 't_font', 't_heading', 't_login', 't_console', 't_glow', 't_pattern', 't_corners', 't_size'];
        $skip = array_merge($targets, ['theme', 'very', 'little', 'pos', 'help', 'mod_light', 'mod_dark']);
        $out = [];
        foreach ($parts as $part) {
            $prev = $out === [] ? null : $out[count($out) - 1];
            if ($prev !== null) {
                $w = self::words($prev);
                $isWhere = false;
                foreach ($targets as $c) {
                    $isWhere = $isWhere || $this->has($w, $prev, $c);
                }
                $isWhat = preg_match('/#[0-9a-f]{3,6}\b/', $prev) === 1 || $this->fontIn($prev) !== null;
                foreach (array_keys($this->lexicon) as $c) {
                    if (! $isWhat && ! in_array($c, $skip, true) && $this->has($w, $prev, $c)) {
                        $isWhat = true;
                    }
                }
                if ($isWhere && ! $isWhat) {
                    $out[count($out) - 1] = $prev . ' ' . $part;
                    continue;
                }
                // "the console calm | minimal": a short part with no place of its own belongs to the part before.
                $cw = self::words($part);
                $partWhere = false;
                foreach ($targets as $c) {
                    $partWhere = $partWhere || $this->has($cw, $part, $c);
                }
                $partStyle = false;
                foreach (array_keys($this->lexicon) as $c) {
                    if (! $partStyle && ! in_array($c, $skip, true) && ! in_array($c, ['neg', 'pos', 'undo', 'reset', 'random', 'forget', 'whatknow', 'like', 'dislike', 'taste'], true) && ! str_starts_with($c, 'c_') && $this->has($cw, $part, $c)) {
                        $partStyle = true;
                    }
                }
                if ($isWhere && $partStyle && ! $partWhere && count($cw) <= 2 && $this->colorIn($cw, $part) === null && $this->fontIn($part) === null && ! $this->has($cw, $part, 'theme')) {
                    $out[count($out) - 1] = $prev . ' ' . $part;
                    continue;
                }
            }
            $out[] = $part;
        }

        return $out;
    }

    /** The language to answer in. */
    public static function detectLanguage(string $raw): string
    {
        return self::detectLanguageScored($raw)[0];
    }

    /** @return array{0: string, 1: float} language and how sure (0 = no clue, English is the default) */
    public static function detectLanguageScored(string $raw): array
    {
        if (preg_match('/[\x{0400}-\x{04FF}]/u', $raw)) {
            return [preg_match('/[ђћџљњјЂЋЏЉЊЈ]/u', $raw) || preg_match('/(^|\s)(направи|тема|боја|бојом|позадина|хоћу|желим|нека|сајдбар|ивице|ћао|здраво|хвала|како|шта|ко|си)(\s|$|[.,!?])/iu', $raw) ? 'sr_cyrl' : 'ru', 5.0];
        }
        $text = ' ' . self::normalize($raw) . ' ';
        $score = ['en' => 0, 'sr' => 0, 'de' => 0, 'es' => 0, 'fr' => 0, 'it' => 0, 'pt' => 0, 'hu' => 0];
        if (preg_match('/[čćšžđ]/iu', $raw)) {
            $score['sr'] += 3;
        }
        if (preg_match('/[äß]/iu', $raw)) {
            $score['de'] += 3;
        }
        if (preg_match('/[őű]/iu', $raw)) {
            $score['hu'] += 3;
        }
        if (preg_match('/[ñ¿¡]/iu', $raw)) {
            $score['es'] += 3;
        }
        if (preg_match('/[ãõ]/iu', $raw)) {
            $score['pt'] += 3;
        }
        if (preg_match('/[èêàçœ]/iu', $raw)) {
            $score['fr'] += 2;
        }
        $vocab = [
            'en' => ['make', 'the', 'with', 'and', 'please', 'theme', 'color', 'colour', 'dark', 'light', 'more', 'add', 'want', 'look', 'background', 'corners', 'rounded', 'cards', 'set', 'change', 'bigger', 'it', 'to', 'a', 'of', 'my',
                'hi', 'hello', 'hey', 'there', 'what', 'can', 'you', 'do', 'how', 'are', 'who', 'thanks', 'thank', 'bye', 'like', 'love', 'remember', 'forget', 'everything', 'about', 'me', 'turn', 'off', 'on', 'show', 'hide', 'enable', 'disable', 'remove', 'that', 'this', 'ugly', 'nice', 'cool', 'undo', 'is', 'i', 'don', 'not', 'your', 'name', 'good', 'great', 'doing', 'whats', 'up'],
            'sr' => ['ime', 'brenda', 'brend', 'sajta', 'naziv', 'slova', 'velika', 'mala', 'kurziv', 'vece', 'manje', 'umesto', 'ikonicu', 'ikonica', 'inicijali', 'heksagonu', 'krug', 'napravi', 'stavi', 'promeni', 'promijeni', 'hocu', 'zelim', 'neka', 'boja', 'boju', 'bojom', 'temu', 'tema', 'sa', 'malo', 'vise', 'jos', 'da', 'je', 'pozadina', 'pozadinu', 'ivice', 'uglove', 'dugme', 'sve', 'molim', 'tamnu', 'svetlu', 'i', 'u', 'na', 'kartice', 'zaobljene', 'bude', 'budu', 'mi', 'ovo', 'treba', 'uradi', 'daj', 'neku',
                'izgled', 'izgleda', 'sjaj', 'sjaja', 'uzorak', 'uzorka', 'pozadine', 'ivicama', 'zaobljenim', 'iznenadi', 'me', 'vrati', 'resetuj', 'veci', 'manji', 'tekst', 'dugmad', 'dugmici', 'meni',
                'plava', 'plavi', 'plavu', 'plavom', 'crvena', 'crveni', 'crvenu', 'crvenom', 'zelena', 'zeleni', 'zelenu', 'zelenom', 'zuta', 'crna', 'crnu', 'bela', 'belu', 'bijela', 'ljubicasta', 'narandzasta', 'roze', 'siva', 'zlatna', 'zlatnom',
                'tamna', 'tamnije', 'svetlija', 'svetlije', 'staklene', 'stakla', 'staklom', 'ivice', 'uglovi', 'malo', 'jace', 'slabije', 'bez', 'kao', 'nesto', 'stranica', 'prijavu', 'neka', 'boje', 'font', 'naslovi', 'uzi', 'siri', 'stavi', 'promeni',
                'cao', 'zdravo', 'pozdrav', 'kako', 'si', 'ko', 'ti', 'hvala', 'radis', 'sta', 'sakrij', 'prikazi', 'ukljuci', 'iskljuci', 'dodaj', 'ovaj', 'ovu', 'obrisi', 'sav', 'futer',
                'tikete', 'obavestenja', 'dole', 'gore', 'levo', 'desno', 'senka', 'senku', 'animirana', 'dugmici', 'dugmicima', 'zapamti', 'volim', 'svidja', 'znas', 'meni', 'zovem', 'se',
                'super', 'odlicno', 'vrati', 'ponisti', 'iznenadi', 'registraciju', 'jezika', 'naslov', 'sredi', 'ulepsaj', 'lepo', 'brate', 'molim', 'te', 'jesi', 'mozes', 'umes', 'nesto'],
            'de' => ['mach', 'mache', 'bitte', 'und', 'mit', 'die', 'der', 'das', 'ein', 'eine', 'farbe', 'dunkel', 'hell', 'ecken', 'schrift', 'hintergrund', 'ich', 'will', 'mehr', 'ist', 'nicht', 'karten', 'etwas', 'design',
                'hallo', 'wie', 'geht', 'gehts', 'danke', 'was', 'machst', 'du', 'wer', 'bist', 'aus', 'zeig', 'versteck', 'mag', 'gefallt', 'tschuss', 'gut'],
            'es' => ['haz', 'hazlo', 'con', 'el', 'la', 'los', 'las', 'un', 'una', 'color', 'tema', 'oscuro', 'oscura', 'fondo', 'quiero', 'mas', 'y', 'por', 'favor', 'esquinas', 'redondeadas', 'tarjetas', 'pon', 'que',
                'hola', 'haces', 'quien', 'eres', 'gracias', 'como', 'estas', 'desactiva', 'activa', 'oculta', 'muestra', 'gusta', 'adios'],
            'fr' => ['fais', 'avec', 'le', 'la', 'les', 'un', 'une', 'couleur', 'theme', 'sombre', 'fond', 'je', 'veux', 'plus', 'et', 'des', 'coins', 'arrondis', 'cartes', 'mets', 'du', 'est',
                'salut', 'bonjour', 'merci', 'ca', 'va', 'qui', 'tu', 'quoi', 'desactive', 'active', 'affiche', 'aime'],
            'it' => ['fai', 'con', 'il', 'lo', 'la', 'gli', 'un', 'una', 'colore', 'tema', 'scuro', 'scura', 'sfondo', 'voglio', 'piu', 'e', 'angoli', 'arrotondati', 'schede', 'metti', 'che', 'per',
                'ciao', 'grazie', 'come', 'stai', 'chi', 'sei', 'cosa', 'disattiva', 'attiva', 'nascondi', 'mostra', 'piace'],
            'pt' => ['faca', 'com', 'o', 'a', 'os', 'as', 'um', 'uma', 'cor', 'tema', 'escuro', 'escura', 'fundo', 'quero', 'mais', 'e', 'cantos', 'arredondados', 'cartoes', 'coloque', 'que', 'deixe',
                'ola', 'oi', 'obrigado', 'obrigada', 'tudo', 'bem', 'voce', 'quem', 'desative', 'ative', 'esconda', 'mostre', 'gosto'],
            'hu' => ['legyen', 'csinald', 'csinalj', 'sotet', 'szin', 'szinu', 'hatter', 'es', 'egy', 'az', 'kerek', 'kartyak', 'kerlek', 'tema', 'temat', 'piros', 'kek', 'zold', 'vilagos', 'nagyobb',
                'szia', 'koszonom', 'koszi', 'hogy', 'vagy', 'ki', 'mit', 'csinalsz', 'kapcsold', 'rejtsd', 'szeretem'],
        ];
        foreach ($vocab as $lang => $list) {
            foreach ($list as $w) {
                if (str_contains($text, ' ' . $w . ' ')) {
                    $score[$lang] += strlen($w) <= 2 ? 0.5 : 1;
                }
            }
        }
        arsort($score);
        $lang = (string) array_key_first($score);

        return $score[$lang] > 0 ? [$lang, (float) $score[$lang]] : ['en', 0.0];
    }

    /* ------------------------------------------------------------------ results */

    private function set(string $key, string $value): void
    {
        $this->out[$key] = $value;
    }

    private function current(string $key): string
    {
        return (string) ($this->out[$key] ?? $this->values[$key] ?? (NexoraSchema::defaults()[$key] ?? ''));
    }

    /** @param array<string, string> $params */
    private function fact(string $key, array $params = []): void
    {
        foreach ($this->facts as $f) {
            if ($f[0] === $key && $f[1] === $params) {
                return;
            }
        }
        $this->facts[] = [$key, $params];
    }

    /**
     * The answer for the editor.
     *
     * @param array<string, mixed> $extra
     * @return array<string, mixed>
     */
    private function answer(string $kind, array $extra = [], bool $greet = false): array
    {
        $t = ThemeAiLocalText::for($this->lang);
        $talk = ThemeAiTalk::t($this->lang);
        $name = $this->memory?->name() ?? '';
        $suggest = [];
        $reply = '';
        if ($kind === 'done' || $kind === 'ask') {
            $items = [];
            foreach ($this->facts as [$key, $params]) {
                $phrase = $t['facts'][$key] ?? $talk[$key] ?? null;
                if (! is_string($phrase)) {
                    continue;
                }
                foreach ($params as $p => $v) {
                    if ($p === 'name' && in_array($key, ['css_added', 'css_removed'], true)) {
                        $v = ThemeAiCss::localName($v, $this->lang);
                    }
                    // Braces in the administrator's own text ("{name}") must stay as they are.
                    $v = str_replace(['{', '}'], ["\u{E000}", "\u{E001}"], (string) $v);
                    $phrase = str_replace('{' . $p . '}', $p === 'name' && isset($t['patterns'][$v]) ? $t['patterns'][$v] : $v, $phrase);
                }
                $items[] = $phrase;
            }
            $items = array_values(array_unique($items));
            if ($items !== []) {
                $more = count($items) > 9 ? ' ' . $talk['and_more'] . ' ' . (count($items) - 9) : '';
                $prefix = isset($extra['prefix']) ? (string) ($talk[$extra['prefix']] ?? '') : (string) $t['done'];
                $reply = $prefix . ' ' . implode(', ', array_slice($items, 0, 9)) . $more . '. ' . $t['tip'];
            }
            if ($this->ask !== null) {
                [$question, $suggest] = $this->question($this->ask, $talk);
                $reply = trim($reply . ' ' . $question);
            }
            unset($extra['prefix']);
            if ($greet && $reply !== '') {
                $reply = ThemeAiTalk::pick($talk['hello_short'] ?? 'Hi!') . ' ' . $reply;
            }
        } else {
            $reply = (string) ($t[$kind] ?? '');
        }
        $reply = str_replace('{name}', $name !== '' ? ', ' . $name : '', $reply);
        $reply = str_replace(["\u{E000}", "\u{E001}"], ['{', '}'], $reply);
        if ($this->lang === 'sr_cyrl') {
            $reply = self::toCyrillic($reply);
        }
        $css = $this->cssChanged ? $this->cssBlock : null;

        return ['reply' => $reply, 'look' => $this->look, 'changes' => $this->out, 'css' => $css, 'learn' => $this->learnTokens(), 'suggest' => $suggest] + $extra;
    }

    /**
     * The question for a setting it is not sure about, and quick replies.
     *
     * @param array<string, mixed> $ask
     * @param array<string, mixed> $talk
     * @return array{0: string, 1: list<string>}
     */
    private function question(array $ask, array $talk): array
    {
        $kind = (string) ($ask['kind'] ?? 'which');
        $label = (string) ($ask['label'] ?? '');
        $raw = trim((string) ($ask['raw'] ?? ''));
        if ($kind === 'which') {
            $list = (array) ($ask['candidates'] ?? []);

            return [str_replace('{list}', '"' . implode('", "', $list) . '"', (string) $talk['ask_which']), array_map(fn (string $c): string => $raw . ' (' . $c . ')', array_slice($list, 0, 4))];
        }
        if ($kind === 'option') {
            $opts = (array) ($ask['options'] ?? []);

            return [str_replace(['{label}', '{list}'], [$label, implode(', ', $opts)], (string) $talk['ask_option']), array_map(fn (string $o): string => $raw . ' ' . $o, array_slice($opts, 0, 6))];
        }
        if ($kind === 'number') {
            [$min, $max] = array_pad((array) ($ask['options'] ?? []), 2, '');

            return [str_replace(['{label}', '{min}', '{max}'], [$label, $min, $max], (string) $talk['ask_number']), []];
        }

        return [str_replace('{label}', $label, (string) $talk[$kind === 'color' ? 'ask_color' : 'ask_text']), []];
    }

    /**
     * A conversational answer (no changes).
     *
     * @param array<string, string> $params
     * @param array<string, mixed>  $extra
     * @return array<string, mixed>
     */
    private function talk(string $kind, array $params = [], array $extra = []): array
    {
        $talk = ThemeAiTalk::t($this->lang);
        $reply = $kind === '' ? (string) ($params['raw'] ?? '') : ThemeAiTalk::pick($talk[$kind] ?? $talk['unknown']);
        foreach ($params as $p => $v) {
            if ($p !== 'raw') {
                $reply = str_replace('{' . $p . '}', $v, $reply);
            }
        }
        $name = $this->memory?->name() ?? '';
        $reply = str_replace('{name}', $name !== '' ? ', ' . $name : '', $reply);
        if ($this->lang === 'sr_cyrl') {
            $reply = self::toCyrillic($reply);
        }

        return ['reply' => $reply, 'look' => '', 'changes' => [], 'css' => null, 'learn' => [], 'suggest' => $extra['suggest'] ?? []] + $extra;
    }

    /** Serbian Latin → Cyrillic for the answer (hex codes and names in quotes stay). */
    private static function toCyrillic(string $s): string
    {
        return (string) preg_replace_callback('/#[0-9a-f]{6}|"[^"]*"|«[^»]*»|[A-Za-zČĆŠŽĐčćšžđ]+/u', function (array $m): string {
            $w = $m[0];
            if ($w[0] === '#' || $w[0] === '"' || preg_match('/^[A-Z]{2,}$/', $w)
                || in_array($w, ['Save', 'Undo', 'Nexora', 'Custom', 'Minecraft', 'Rust', 'Looks', 'Look', 'Gemini', 'Claude', 'OpenAI', 'Ollama', 'Vercel', 'Discord'], true)) {
                return $w;
            }

            return strtr($w, [
                'Lj' => 'Љ', 'Nj' => 'Њ', 'Dž' => 'Џ', 'lj' => 'љ', 'nj' => 'њ', 'dž' => 'џ',
                'A' => 'А', 'B' => 'Б', 'V' => 'В', 'G' => 'Г', 'D' => 'Д', 'Đ' => 'Ђ', 'E' => 'Е', 'Ž' => 'Ж', 'Z' => 'З', 'I' => 'И', 'J' => 'Ј', 'K' => 'К',
                'L' => 'Л', 'M' => 'М', 'N' => 'Н', 'O' => 'О', 'P' => 'П', 'R' => 'Р', 'S' => 'С', 'T' => 'Т', 'Ć' => 'Ћ', 'U' => 'У', 'F' => 'Ф', 'H' => 'Х',
                'C' => 'Ц', 'Č' => 'Ч', 'Š' => 'Ш',
                'a' => 'а', 'b' => 'б', 'v' => 'в', 'g' => 'г', 'd' => 'д', 'đ' => 'ђ', 'e' => 'е', 'ž' => 'ж', 'z' => 'з', 'i' => 'и', 'j' => 'ј', 'k' => 'к',
                'l' => 'л', 'm' => 'м', 'n' => 'н', 'o' => 'о', 'p' => 'п', 'r' => 'р', 's' => 'с', 't' => 'т', 'ć' => 'ћ', 'u' => 'у', 'f' => 'ф', 'h' => 'х',
                'c' => 'ц', 'č' => 'ч', 'š' => 'ш',
            ]);
        }, $s);
    }

    /* ------------------------------------------------------------------ colour maths */

    private static function hex6(string $hex): string
    {
        $hex = ltrim(strtolower($hex), '#');
        if (strlen($hex) === 3) {
            $hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
        }

        return '#' . $hex;
    }

    /** @return array{0: float, 1: float, 2: float} hue 0-360, saturation and lightness 0-1 */
    public static function hsl(string $hex): array
    {
        $hex = ltrim(self::hex6($hex), '#');
        if (! preg_match('/^[0-9a-f]{6}$/', $hex)) {
            return [0.0, 0.0, 0.0];
        }
        $r = hexdec(substr($hex, 0, 2)) / 255;
        $g = hexdec(substr($hex, 2, 2)) / 255;
        $b = hexdec(substr($hex, 4, 2)) / 255;
        $max = max($r, $g, $b);
        $min = min($r, $g, $b);
        $l = ($max + $min) / 2;
        if ($max === $min) {
            return [0.0, 0.0, $l];
        }
        $d = $max - $min;
        $s = $l > .5 ? $d / (2 - $max - $min) : $d / ($max + $min);
        $h = match ($max) {
            $r => ($g - $b) / $d + ($g < $b ? 6 : 0),
            $g => ($b - $r) / $d + 2,
            default => ($r - $g) / $d + 4,
        };

        return [$h * 60, $s, $l];
    }

    public static function fromHsl(float $h, float $s, float $l): string
    {
        $h = fmod(fmod($h, 360) + 360, 360) / 360;
        $s = max(0.0, min(1.0, $s));
        $l = max(0.0, min(1.0, $l));
        if ($s == 0.0) {
            $r = $g = $b = $l;
        } else {
            $q = $l < .5 ? $l * (1 + $s) : $l + $s - $l * $s;
            $p = 2 * $l - $q;
            $f = static function (float $t) use ($p, $q): float {
                $t = $t < 0 ? $t + 1 : ($t > 1 ? $t - 1 : $t);

                return $t < 1 / 6 ? $p + ($q - $p) * 6 * $t : ($t < .5 ? $q : ($t < 2 / 3 ? $p + ($q - $p) * (2 / 3 - $t) * 6 : $p));
            };
            $r = $f($h + 1 / 3);
            $g = $f($h);
            $b = $f($h - 1 / 3);
        }

        return sprintf('#%02x%02x%02x', (int) round($r * 255), (int) round($g * 255), (int) round($b * 255));
    }

    private static function shiftHue(string $hex, float $deg): string
    {
        [$h, $s, $l] = self::hsl($hex);

        return self::fromHsl($h + $deg, $s, $l);
    }
}
