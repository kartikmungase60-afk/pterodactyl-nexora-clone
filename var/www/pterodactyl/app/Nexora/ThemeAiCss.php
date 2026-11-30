<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:7e6c83d3b1
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * Nexora AI: Custom CSS (1.72.0).
 *
 * A library of CSS effects that no setting can do, asked for in plain words ("shadow under the cards",
 * "animated background", "hide the footer", "glow on the buttons", "senka na karticama"...), plus CSS the
 * administrator pastes. Everything lives in the AI's own block inside Custom CSS (see ThemeAi::CSS_START),
 * one marked piece per effect, so an effect can be replaced or removed again. The administrator's own
 * Custom CSS is never touched.
 */
final class ThemeAiCss
{
    /**
     * id => [English name, list of word groups that must ALL be in the sentence, css, exclusive].
     * "exclusive": the sentence is fully handled here (e.g. "glow on the buttons" is not the background glow).
     */
    private const SNIPPETS = [
        'button-glow' => ['glowing buttons', [['glow*', 'sjaj*', 'svetl*', 'leucht*', 'brillo*', 'lueur*', 'bagliore*', 'brilho*', 'ragyog*', 'svechen*', 'neon*'], ['button*', 'dugm*', 'knopf*', 'knoepf*', 'boton*', 'bouton*', 'pulsant*', 'botao', 'botoes', 'gomb*', 'knopk*']],
            '.nx-btn-primary,.nx-btn.nx-btn-primary{box-shadow:0 0 0 1px color-mix(in srgb,var(--primary) 50%,transparent),0 6px 22px -4px color-mix(in srgb,var(--primary) 70%,transparent)}', true],
        'button-caps' => ['uppercase buttons', [['button*', 'dugm*', 'knopf*', 'boton*', 'bouton*', 'pulsant*', 'botao', 'botoes', 'gomb*', 'knopk*'], ['uppercase', 'caps', 'velik* slov*', 'velika', 'velikim', 'grossbuchstab*', 'mayuscul*', 'majuscul*', 'maiuscol*', 'maiuscul*', 'nagybetu*', 'zaglavn*']],
            '.nx-btn{text-transform:uppercase;letter-spacing:.05em;font-weight:600}', true],
        'button-pill' => ['pill buttons', [['button*', 'dugm*', 'knopf*', 'boton*', 'bouton*', 'pulsant*', 'botao', 'botoes', 'gomb*', 'knopk*'], ['pill*', 'okrugl*', 'oval*', 'kapsul*', 'capsul*', 'rund*', 'redond*', 'arrondi*', 'arrotond*', 'kerek*', 'kruglye']],
            '.nx-btn{border-radius:999px}', true],
        'button-big' => ['bigger buttons', [['button*', 'dugm*', 'knopf*', 'boton*', 'bouton*', 'pulsant*', 'botao', 'botoes', 'gomb*', 'knopk*'], ['bigger', 'larger', 'veci', 'veca', 'vece', 'vecim', 'groesser*', 'grosser*', 'mas grande*', 'plus grand*', 'piu grand*', 'maior*', 'nagyobb*', 'bolshe', 'krupnee']],
            '.nx-btn{padding:.62rem 1.15rem;font-size:14px}', true],
        'card-shadow' => ['soft shadows under the cards', [['shadow*', 'senk*', 'sjen*', 'schatten*', 'sombra*', 'ombre*', 'ombra*', 'arnyek*', 'ten', 'teni']],
            '.nx-card,.nx-box,.nx-stat{box-shadow:0 1px 0 color-mix(in srgb,var(--foreground) 4%,transparent) inset,0 14px 34px -16px rgb(0 0 0/.65)}', false],
        'card-lift' => ['cards lift on hover', [['hover*', 'lebd*', 'podiz*', 'podign*', 'lift*', 'heb*', 'elev*', 'solleva*', 'levant*', 'emel*', 'podnim*', 'prelaz* mis*', 'mouse']],
            '.nx-card{transition:transform .2s ease,box-shadow .2s ease}.nx-card:hover{transform:translateY(-3px);box-shadow:0 18px 40px -18px color-mix(in srgb,var(--primary) 55%,transparent)}', false],
        'card-glow' => ['glowing card borders', [['glow*', 'sjaj*', 'leucht*', 'brillo*', 'lueur*', 'bagliore*', 'brilho*', 'ragyog*', 'svechen*', 'neon*'], ['card*', 'kartic*', 'karte*', 'tarjet*', 'carte*', 'schede', 'cartoe*', 'kartya*', 'kartochk*', 'box*']],
            '.nx-card,.nx-box{box-shadow:0 0 0 1px color-mix(in srgb,var(--primary) 35%,transparent),0 0 26px -10px color-mix(in srgb,var(--primary) 60%,transparent)}', true],
        'animated-bg' => ['slowly moving colour background', [['animira*', 'animat*', 'pokretn*', 'pomera*', 'pomjera*', 'moving', 'bewegt*', 'animad*', 'anime*', 'mozg*', 'dvizh*', 'zivu', 'ziva', 'zivo', 'live'], ['pozadin*', 'background*', 'hintergrund*', 'fondo*', 'fond', 'fundo*', 'sfondo*', 'hatter*', 'fon', 'fona']],
            'body{background-image:linear-gradient(125deg,var(--background) 0%,color-mix(in srgb,var(--primary) 13%,var(--background)) 35%,var(--background) 55%,color-mix(in srgb,var(--accent) 11%,var(--background)) 80%,var(--background) 100%)!important;background-size:320% 320%!important;animation:nxai-bg 22s ease-in-out infinite}@keyframes nxai-bg{0%,100%{background-position:0% 40%}50%{background-position:100% 60%}}@media (prefers-reduced-motion:reduce){body{animation:none}}', true],
        'page-fade' => ['pages fade in smoothly', [['animacij*', 'animation*', 'animate*', 'fade*', 'glatk*', 'smooth*', 'tecn*', 'sanft*', 'suave*', 'fluid*', 'fluide', 'sima*', 'plavn*', 'prelaz*', 'transition*', 'tranzicij*', 'ubergang*', 'uebergang*']],
            '.nx-content,.nx-page{animation:nxai-in .38s cubic-bezier(.2,.7,.2,1) both}@keyframes nxai-in{from{opacity:0;transform:translateY(8px)}}@media (prefers-reduced-motion:reduce){.nx-content,.nx-page{animation:none}}', false],
        'no-motion' => ['no animations', [['bez', 'no', 'without', 'ohne', 'sin', 'sans', 'senza', 'sem', 'nelkul', 'iskljuc*', 'ugasi*', 'ukloni*', 'remove', 'disable', 'stop*', 'zaustav*'], ['animacij*', 'animation*', 'animated', 'animaci*', 'pokret*']],
            '*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}', true],
        'title-gradient' => ['gradient titles', [['gradijent*', 'gradient*', 'prelaz*', 'prelijev*', 'verlauf*', 'degrad*', 'sfumat*', 'atmenet*'], ['naslov*', 'heading*', 'title*', 'titl*', 'ueberschrift*', 'uberschrift*', 'titulo*', 'titre*', 'titolo*', 'cim', 'cimek', 'zagolov*', 'h1']],
            'h1,h2,.nx-title{background:linear-gradient(90deg,var(--primary),var(--accent));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}', true],
        'title-glow' => ['glowing titles', [['glow*', 'sjaj*', 'svetl*', 'leucht*', 'brillo*', 'lueur*', 'bagliore*', 'brilho*', 'ragyog*', 'svechen*', 'neon*'], ['naslov*', 'heading*', 'title*', 'titl*', 'ueberschrift*', 'uberschrift*', 'titulo*', 'titre*', 'titolo*', 'cim', 'cimek', 'zagolov*']],
            'h1,h2,.nx-title{text-shadow:0 0 20px color-mix(in srgb,var(--primary) 65%,transparent)}', true],
        'scrollbar-color' => ['scrollbar in the theme colour', [['scroll*', 'skrol*', 'klizac*', 'traka za pomer*', 'bildlauf*', 'desplaz*', 'defil*', 'barra di scorr*', 'rolagem', 'gorgeto*', 'prokrut*']],
            '::-webkit-scrollbar-thumb{background-color:color-mix(in oklab,var(--primary) 65%,transparent)!important}*{scrollbar-color:color-mix(in oklab,var(--primary) 65%,transparent) transparent}', false],
        'scrollbar-hide' => ['hidden scrollbars', [['scroll*', 'skrol*', 'klizac*', 'bildlauf*', 'desplaz*', 'defil*', 'rolagem', 'gorgeto*', 'prokrut*'], ['sakrij*', 'hide', 'ukloni*', 'makni*', 'remove', 'bez', 'without', 'ausblend*', 'versteck*', 'ocult*', 'esconder', 'nascond*', 'cacher', 'masquer', 'elrejt*', 'skryt*']],
            '*{scrollbar-width:none}::-webkit-scrollbar{display:none}', true],
        'selection' => ['text selection in the theme colour', [['selekcij*', 'oznacen*', 'obelezen*', 'selection', 'select*', 'markier*', 'auswahl*', 'seleccion*', 'selezion*', 'selecao', 'kijeloles*', 'vydelen*']],
            '::selection{background:color-mix(in srgb,var(--primary) 45%,transparent);color:var(--foreground)}', true],
        'hide-credits' => ['hidden footer credits', [['futer*', 'footer*', 'podnozj*', 'credit*', 'potpis*', 'powered', 'fusszeile*', 'pie de pagina', 'pied de page', 'pie*', 'rodape*', 'lablec*', 'podval*', 'kredit*'], ['sakrij*', 'hide', 'ukloni*', 'makni*', 'remove', 'bez', 'without', 'izbaci*', 'obrisi*', 'ausblend*', 'versteck*', 'entfern*', 'ocult*', 'quitar', 'esconder', 'nascond*', 'rimuov*', 'cacher', 'masquer', 'supprim*', 'elrejt*', 'skryt*', 'ubrat*']],
            '.nx-credits{display:none!important}', true],
        'logo-glow' => ['glowing logo', [['logo*', 'logotip*'], ['glow*', 'sjaj*', 'svetl*', 'leucht*', 'brillo*', 'lueur*', 'bagliore*', 'brilho*', 'ragyog*', 'svechen*', 'neon*']],
            '.nx-sb-brand img,.nx-logo-d,.nx-logo-l{filter:drop-shadow(0 0 10px color-mix(in srgb,var(--primary) 70%,transparent))}', true],
        'sidebar-shadow' => ['shadow next to the sidebar', [['sidebar*', 'meni', 'menu*', 'bocn*', 'seitenleiste*', 'barra lateral', 'barre laterale', 'oldalsav*', 'bokov*'], ['shadow*', 'senk*', 'sjen*', 'schatten*', 'sombra*', 'ombre*', 'ombra*', 'arnyek*', 'ten', 'teni']],
            '.nx-sb{box-shadow:12px 0 40px -20px rgb(0 0 0/.7)}', true],
        'link-underline' => ['animated link underline', [['link*', 'veze', 'linkov*'], ['underline*', 'podvuc*', 'podvuk*', 'podcrta*', 'unterstrich*', 'subrayad*', 'soulign*', 'sottolin*', 'sublinh*', 'alahuz*', 'podcherk*']],
            '.nx-content a:not(.nx-btn){text-decoration:none;background:linear-gradient(currentColor,currentColor) 0 100%/0 1px no-repeat;transition:background-size .25s}.nx-content a:not(.nx-btn):hover{background-size:100% 1px}', true],
        'grayscale-offline' => ['offline servers in grey', [['offline*', 'ugasen*', 'iskljucen*', 'stopped', 'gestoppt*', 'apagad*', 'eteint*', 'spent*', 'desligad*', 'leallit*', 'vykljuchen*'], ['siv*', 'grey', 'gray', 'grau*', 'gris*', 'grigi*', 'cinza*', 'szurke*', 'seryj', 'seryy', 'seroe', 'blijed*', 'bled*', 'faded', 'blass*']],
            '.nx-card[data-state="offline"],.nx-card.is-offline{filter:grayscale(.85);opacity:.75}', true],
    ];

    /** "remove all the CSS", "obriši sav CSS", ... */
    private const CLEAR = [['css', 'stil*', 'styl*', 'efekt*', 'effect*', 'effet*', 'effett*', 'efeito*'], ['obrisi*', 'ukloni*', 'makni*', 'izbrisi*', 'ocisti*', 'resetuj*', 'remove', 'delete', 'clear', 'reset', 'entfern*', 'losch*', 'loesch*', 'borra*', 'elimin*', 'quita*', 'supprim*', 'efface*', 'cancell*', 'rimuov*', 'apaga*', 'remov*', 'torol*', 'udal*', 'ochist*']];

    private const ALL = ['sav', 'sve', 'ceo', 'cijel*', 'all', 'every*', 'alle*', 'todo', 'todos', 'tout', 'tous', 'tutto', 'tutti', 'tudo', 'minden*', 'vse', 'ves'];

    private const NEG = ['bez', 'no', 'without', 'ohne', 'kein*', 'sin', 'sans', 'senza', 'sem', 'nelkul', 'iskljuc*', 'ugasi*', 'ukloni*', 'makni*', 'skloni*', 'izbaci*', 'obrisi*', 'remove*', 'disable*', 'entfern*', 'quita*', 'elimin*', 'supprim*', 'rimuov*', 'togli*', 'torol*', 'ubrat*', 'ubrat'];

    /**
     * Reads one part of a request.
     *
     * @return array{block: string, facts: list<array{0: string, 1: array<string, string>}>, exclusive: bool}|null null = nothing about CSS
     */
    public static function handle(string $rawPart, string $norm, string $block): ?array
    {
        $words = array_values(array_filter(explode(' ', $norm), fn (string $w): bool => $w !== '' && $w !== 'zzsplit'));

        // Pasted CSS: "add this css: .nx-card { border: 0 }" (also several rules).
        if (preg_match('/[^{}]*\{[^{}]*:[^{}]*\}/s', $rawPart) && preg_match('/[.#a-z\-\[\]*:]+[^{}]*\{/i', $rawPart)) {
            $start = strcspn($rawPart, '.#*:[abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ@');
            $css = substr($rawPart, $start);
            // Only from the first selector: words before it ("dodaj ovaj css:") are not CSS.
            if (preg_match('/([.#*:@\[]|\b(?:body|html|h[1-6]|a|button|input|div|span|img|p|ul|li|table|nav|main|header|footer|section|aside)\b)[^{}]*\{.*\}/s', $rawPart, $m)) {
                $css = $m[0];
            }
            $css = ThemeAi::cleanCss($css);
            if ($css === '') {
                return null;
            }
            $n = 1;
            while (str_contains($block, '/* ai:pasted-' . $n . ' */')) {
                $n++;
            }

            return ['block' => self::put($block, 'pasted-' . $n, $css), 'facts' => [['css_pasted', []]], 'exclusive' => true];
        }

        // Remove all of the AI's CSS.
        if (self::group($words, $norm, self::CLEAR[0]) && self::group($words, $norm, self::CLEAR[1]) && (self::group($words, $norm, self::ALL) || in_array('css', $words, true))) {
            return ['block' => '', 'facts' => [['css_cleared', []]], 'exclusive' => true];
        }

        $neg = self::group($words, $norm, self::NEG);
        $facts = [];
        $exclusive = false;
        $matched = [];
        foreach (self::SNIPPETS as $id => [$name, $groups, $css, $excl]) {
            // "animated background" is not also "pages fade in".
            if ($id === 'page-fade' && in_array('animated-bg', $matched, true)) {
                continue;
            }
            $all = true;
            foreach ($groups as $g) {
                $all = $all && self::group($words, $norm, $g);
            }
            if (! $all) {
                continue;
            }
            $matched[] = $id;
            // The power buttons have their own settings (Layout → Button Look / Shape).
            if (str_starts_with($id, 'button-') && self::group($words, $norm, ['power', 'napajanj*', 'start*', 'stop*', 'restart*', 'pokreni', 'ugasi', 'kill'])) {
                continue;
            }
            $isHide = in_array($id, ['hide-credits', 'scrollbar-hide', 'no-motion'], true);
            if ($neg && ! $isHide) {
                if (str_contains($block, '/* ai:' . $id . ' */')) {
                    $block = self::remove($block, $id);
                    $facts[] = ['css_removed', ['name' => $name]];
                    $exclusive = $exclusive || $excl;
                }
                continue;
            }
            $block = self::put($block, $id, $css);
            $facts[] = ['css_added', ['name' => $name]];
            $exclusive = $exclusive || $excl;
            // "hide scrollbars" also matches "scrollbar colour": one is enough.
            if ($id === 'scrollbar-hide') {
                $block = self::remove($block, 'scrollbar-color');
                $facts = array_values(array_filter($facts, fn (array $f): bool => ($f[1]['name'] ?? '') !== self::SNIPPETS['scrollbar-color'][0]));
            }
            if ($id === 'no-motion') {
                $block = self::remove($block, 'page-fade');
                $block = self::remove($block, 'animated-bg');
                $facts = array_values(array_filter($facts, fn (array $f): bool => ! in_array($f[1]['name'] ?? '', [self::SNIPPETS['page-fade'][0], self::SNIPPETS['animated-bg'][0]], true)));
            }
        }

        return $facts === [] ? null : ['block' => $block, 'facts' => $facts, 'exclusive' => $exclusive];
    }

    /** Names of the effects in the other languages (English is in SNIPPETS). */
    private const NAMES = [
        'sr' => ['button-glow' => 'dugmad koja sijaju', 'button-caps' => 'dugmad velikim slovima', 'button-pill' => 'okrugla dugmad', 'button-big' => 'veća dugmad', 'card-shadow' => 'meka senka ispod kartica',
            'card-lift' => 'kartice se podignu pod mišem', 'card-glow' => 'kartice sa sjajnim ivicama', 'animated-bg' => 'pozadina u boji koja se polako pomera', 'page-fade' => 'stranice se glatko pojave',
            'no-motion' => 'bez animacija', 'title-gradient' => 'naslovi u gradijentu', 'title-glow' => 'naslovi koji sijaju', 'scrollbar-color' => 'skrol traka u boji teme', 'scrollbar-hide' => 'sakrivene skrol trake',
            'selection' => 'označen tekst u boji teme', 'hide-credits' => 'sakriven potpis u futeru', 'logo-glow' => 'logo koji sija', 'sidebar-shadow' => 'senka pored sidebara',
            'link-underline' => 'animirano podvlačenje linkova', 'grayscale-offline' => 'ugašeni serveri u sivom', 'pasted' => 'tvoj CSS'],
        'de' => ['button-glow' => 'leuchtende Buttons', 'button-caps' => 'Buttons in Großbuchstaben', 'button-pill' => 'runde Buttons', 'button-big' => 'größere Buttons', 'card-shadow' => 'weiche Schatten unter den Karten',
            'card-lift' => 'Karten heben sich beim Überfahren', 'card-glow' => 'leuchtende Kartenränder', 'animated-bg' => 'sanft bewegter Farbhintergrund', 'page-fade' => 'Seiten blenden weich ein',
            'no-motion' => 'keine Animationen', 'title-gradient' => 'Überschriften mit Verlauf', 'title-glow' => 'leuchtende Überschriften', 'scrollbar-color' => 'Scrollbalken in Themenfarbe',
            'scrollbar-hide' => 'versteckte Scrollbalken', 'selection' => 'Textauswahl in Themenfarbe', 'hide-credits' => 'Fußzeilen-Credits ausgeblendet', 'logo-glow' => 'leuchtendes Logo',
            'sidebar-shadow' => 'Schatten neben der Seitenleiste', 'link-underline' => 'animierte Link-Unterstreichung', 'grayscale-offline' => 'Offline-Server in Grau', 'pasted' => 'dein CSS'],
        'es' => ['button-glow' => 'botones brillantes', 'button-caps' => 'botones en mayúsculas', 'button-pill' => 'botones redondos', 'button-big' => 'botones más grandes', 'card-shadow' => 'sombras suaves en las tarjetas',
            'card-lift' => 'tarjetas que se elevan al pasar', 'card-glow' => 'bordes brillantes en tarjetas', 'animated-bg' => 'fondo de color en movimiento', 'page-fade' => 'páginas con aparición suave',
            'no-motion' => 'sin animaciones', 'title-gradient' => 'títulos con degradado', 'title-glow' => 'títulos brillantes', 'scrollbar-color' => 'barra de desplazamiento del color del tema',
            'scrollbar-hide' => 'barras de desplazamiento ocultas', 'selection' => 'selección de texto del color del tema', 'hide-credits' => 'créditos del pie ocultos', 'logo-glow' => 'logo brillante',
            'sidebar-shadow' => 'sombra junto a la barra lateral', 'link-underline' => 'subrayado animado de enlaces', 'grayscale-offline' => 'servidores apagados en gris', 'pasted' => 'tu CSS'],
        'fr' => ['button-glow' => 'boutons lumineux', 'button-caps' => 'boutons en majuscules', 'button-pill' => 'boutons arrondis', 'button-big' => 'boutons plus grands', 'card-shadow' => 'ombres douces sous les cartes',
            'card-lift' => 'cartes qui se soulèvent au survol', 'card-glow' => 'bords de cartes lumineux', 'animated-bg' => 'fond coloré en mouvement', 'page-fade' => 'pages qui apparaissent en douceur',
            'no-motion' => 'sans animations', 'title-gradient' => 'titres en dégradé', 'title-glow' => 'titres lumineux', 'scrollbar-color' => 'barre de défilement couleur du thème',
            'scrollbar-hide' => 'barres de défilement masquées', 'selection' => 'sélection de texte couleur du thème', 'hide-credits' => 'crédits du pied de page masqués', 'logo-glow' => 'logo lumineux',
            'sidebar-shadow' => 'ombre à côté de la barre latérale', 'link-underline' => 'soulignement animé des liens', 'grayscale-offline' => 'serveurs éteints en gris', 'pasted' => 'ton CSS'],
        'it' => ['button-glow' => 'pulsanti luminosi', 'button-caps' => 'pulsanti in maiuscolo', 'button-pill' => 'pulsanti arrotondati', 'button-big' => 'pulsanti più grandi', 'card-shadow' => 'ombre morbide sotto le schede',
            'card-lift' => 'schede che si sollevano al passaggio', 'card-glow' => 'bordi luminosi delle schede', 'animated-bg' => 'sfondo colorato in movimento', 'page-fade' => 'pagine che appaiono dolcemente',
            'no-motion' => 'nessuna animazione', 'title-gradient' => 'titoli sfumati', 'title-glow' => 'titoli luminosi', 'scrollbar-color' => 'barra di scorrimento nel colore del tema',
            'scrollbar-hide' => 'barre di scorrimento nascoste', 'selection' => 'selezione del testo nel colore del tema', 'hide-credits' => 'crediti del piè di pagina nascosti', 'logo-glow' => 'logo luminoso',
            'sidebar-shadow' => 'ombra accanto alla barra laterale', 'link-underline' => 'sottolineatura animata dei link', 'grayscale-offline' => 'server spenti in grigio', 'pasted' => 'il tuo CSS'],
        'pt' => ['button-glow' => 'botões brilhantes', 'button-caps' => 'botões em maiúsculas', 'button-pill' => 'botões arredondados', 'button-big' => 'botões maiores', 'card-shadow' => 'sombras suaves nos cartões',
            'card-lift' => 'cartões que sobem ao passar o mouse', 'card-glow' => 'bordas brilhantes nos cartões', 'animated-bg' => 'fundo colorido em movimento', 'page-fade' => 'páginas que aparecem suavemente',
            'no-motion' => 'sem animações', 'title-gradient' => 'títulos em degradê', 'title-glow' => 'títulos brilhantes', 'scrollbar-color' => 'barra de rolagem na cor do tema',
            'scrollbar-hide' => 'barras de rolagem ocultas', 'selection' => 'seleção de texto na cor do tema', 'hide-credits' => 'créditos do rodapé ocultos', 'logo-glow' => 'logo brilhante',
            'sidebar-shadow' => 'sombra ao lado da barra lateral', 'link-underline' => 'sublinhado animado nos links', 'grayscale-offline' => 'servidores desligados em cinza', 'pasted' => 'seu CSS'],
        'hu' => ['button-glow' => 'ragyogó gombok', 'button-caps' => 'nagybetűs gombok', 'button-pill' => 'kerek gombok', 'button-big' => 'nagyobb gombok', 'card-shadow' => 'lágy árnyék a kártyák alatt',
            'card-lift' => 'kártyák emelkednek egérre', 'card-glow' => 'ragyogó kártyaszélek', 'animated-bg' => 'lassan mozgó színes háttér', 'page-fade' => 'oldalak lágy megjelenése',
            'no-motion' => 'animációk nélkül', 'title-gradient' => 'színátmenetes címek', 'title-glow' => 'ragyogó címek', 'scrollbar-color' => 'görgetősáv a téma színében',
            'scrollbar-hide' => 'rejtett görgetősávok', 'selection' => 'szövegkijelölés a téma színében', 'hide-credits' => 'rejtett lábléc', 'logo-glow' => 'ragyogó logó',
            'sidebar-shadow' => 'árnyék az oldalsáv mellett', 'link-underline' => 'animált link aláhúzás', 'grayscale-offline' => 'kikapcsolt szerverek szürkén', 'pasted' => 'a te CSS-ed'],
        'ru' => ['button-glow' => 'светящиеся кнопки', 'button-caps' => 'кнопки заглавными', 'button-pill' => 'круглые кнопки', 'button-big' => 'кнопки крупнее', 'card-shadow' => 'мягкие тени под карточками',
            'card-lift' => 'карточки поднимаются при наведении', 'card-glow' => 'светящиеся края карточек', 'animated-bg' => 'медленно движущийся цветной фон', 'page-fade' => 'плавное появление страниц',
            'no-motion' => 'без анимаций', 'title-gradient' => 'заголовки с градиентом', 'title-glow' => 'светящиеся заголовки', 'scrollbar-color' => 'полоса прокрутки в цвет темы',
            'scrollbar-hide' => 'скрытые полосы прокрутки', 'selection' => 'выделение текста в цвет темы', 'hide-credits' => 'скрытые подписи в подвале', 'logo-glow' => 'светящийся логотип',
            'sidebar-shadow' => 'тень у боковой панели', 'link-underline' => 'анимированное подчёркивание ссылок', 'grayscale-offline' => 'выключенные серверы серым', 'pasted' => 'твой CSS'],
    ];

    /** The name of an effect (given by its English name) in a language. */
    public static function localName(string $english, string $lang): string
    {
        $lang = $lang === 'sr_cyrl' ? 'sr' : $lang;
        foreach (self::SNIPPETS as $id => $s) {
            if ($s[0] === $english) {
                return self::NAMES[$lang][$id] ?? $english;
            }
        }

        return $english;
    }

    /** Names of the effects in the AI's block (for "what CSS did you add?"). @return list<string> */
    public static function effects(string $block): array
    {
        preg_match_all('#/\* ai:([a-z0-9-]+) \*/#', $block, $m);
        $out = [];
        foreach ($m[1] as $id) {
            $out[] = self::SNIPPETS[$id][0] ?? 'your own CSS';
        }

        return array_values(array_unique($out));
    }

    private static function put(string $block, string $id, string $css): string
    {
        $block = self::remove($block, $id);

        return trim($block . "\n/* ai:" . $id . " */\n" . $css . "\n/* /ai:" . $id . ' */');
    }

    private static function remove(string $block, string $id): string
    {
        $re = '#\s*/\* ai:' . preg_quote($id, '#') . ' \*/.*?/\* /ai:' . preg_quote($id, '#') . ' \*/#s';

        return trim((string) preg_replace($re, '', $block));
    }

    /** @param list<string> $words @param list<string> $stems */
    private static function group(array $words, string $norm, array $stems): bool
    {
        foreach ($stems as $s) {
            if (str_contains($s, ' ')) {
                $re = '/(^| )' . str_replace(['\*', ' '], ['[a-z0-9]*', ' +'], preg_quote($s, '/')) . '( |$)/';
                if (preg_match($re, $norm)) {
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
}
