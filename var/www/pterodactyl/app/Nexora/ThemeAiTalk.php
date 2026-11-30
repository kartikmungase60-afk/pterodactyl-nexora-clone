<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:7605d5164c
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * Nexora AI: conversation (1.72.0).
 *
 * Small talk in every language it speaks ("ćao", "kako si", "šta radiš", "who are you", "danke", "hola"...),
 * and the texts of the newer abilities: asking back, Custom CSS, every setting, memory. Several variants per
 * answer so it does not sound like a machine. Serbian Cyrillic answers are made from the Latin texts.
 */
final class ThemeAiTalk
{
    /** intent => phrases (normalized; * = start of a word). */
    private const INTENTS = [
        'greet' => ['cao', 'ciao', 'zdravo', 'zdravo svima', 'pozdrav', 'pozz', 'poz', 'hej', 'hey', 'hi', 'hello', 'helo', 'yo', 'hallo', 'servus', 'moin', 'gruss gott', 'hola', 'buenas',
            'salut', 'bonjour', 'bonsoir', 'ola', 'oi', 'szia', 'sziasztok', 'hello bello', 'privet', 'zdravstvuj*', 'dobar dan', 'dobro jutro', 'dobro vece', 'dobra vecer', 'good morning',
            'good evening', 'good afternoon', 'guten tag', 'guten morgen', 'buenos dias', 'buongiorno', 'bom dia', 'jo napot', 'dobryj den', 'dobroe utro', 'selam', 'merhaba', 'ej', 'evo me'],
        'howareyou' => ['kako si', 'kako ste', 'kako ide', 'sta ima', 'sta ima novo', 'kako je', 'jesi dobro', 'how are you', 'how r u', 'how are u', 'hows it going', 'how is it going',
            'whats up', 'sup', 'wie gehts', 'wie geht es dir', 'wie geht s', 'que tal', 'como estas', 'como va', 'comment ca va', 'ca va', 'come stai', 'come va', 'tudo bem', 'como vai',
            'como voce esta', 'hogy vagy', 'mi ujsag', 'kak dela', 'kak ty'],
        'doing' => ['sta radis', 'sta to radis', 'sta radite', 'what are you doing', 'what r u doing', 'what you doing', 'what do you do', 'was machst du', 'que haces', 'que estas haciendo',
            'que fais tu', 'tu fais quoi', 'cosa fai', 'che fai', 'o que voce faz', 'o que fazes', 'o que esta fazendo', 'mit csinalsz', 'chto delaesh', 'chem zanimaesh*'],
        'who' => ['ko si', 'ko si ti', 'sta si ti', 'kako se zoves', 'who are you', 'what are you', 'whats your name', 'what is your name', 'wer bist du', 'wie heisst du', 'quien eres',
            'como te llamas', 'qui es tu', 'tu es qui', 'comment tu t appelles', 'chi sei', 'come ti chiami', 'quem e voce', 'quem es tu', 'qual e o seu nome', 'ki vagy', 'hogy hivnak',
            'kto ty', 'kak tebja zovut', 'kak tebya zovut', 'jesi li ai', 'are you ai', 'are you a bot', 'jesi li bot', 'jesi bot', 'si li robot'],
        'thanks' => ['hvala', 'hvala ti', 'hvala puno', 'fala', 'falim', 'tnx', 'thx', 'thanks', 'thank you', 'thank u', 'ty', 'danke', 'danke schon', 'vielen dank', 'gracias', 'merci',
            'grazie', 'obrigado', 'obrigada', 'koszonom', 'koszi', 'kosz', 'spasibo', 'blagodarju', 'cheers'],
        'bye' => ['cao cao', 'zbogom', 'vidimo se', 'laku noc', 'prijatno', 'bye', 'bye bye', 'goodbye', 'see you', 'see ya', 'good night', 'tschuss', 'tschuess', 'auf wiedersehen', 'gute nacht',
            'adios', 'hasta luego', 'au revoir', 'bonne nuit', 'a dopo', 'arrivederci', 'buona notte', 'tchau', 'ate logo', 'viszlat', 'jo ejszakat', 'poka', 'do svidanija', 'do svidaniya'],
        'compliment' => ['lepo', 'lijepo', 'super', 'odlicno', 'savrseno', 'top', 'extra', 'bravo', 'ludilo', 'kul', 'cool', 'nice', 'great', 'awesome', 'amazing', 'perfect', 'love it',
            'wow', 'beautiful', 'toll', 'super gemacht', 'genial', 'perfekt', 'wunderschon', 'genial', 'perfecto', 'precioso', 'magnifique', 'parfait', 'genial', 'bellissimo', 'perfetto',
            'lindo', 'perfeito', 'otimo', 'szuper', 'csodas', 'tokeletes', 'klass', 'krasivo', 'otlichno', 'super je', 'bas lepo', 'svidja mi se', 'dopada mi se', 'good job', 'well done', 'svaka cast'],
        'insult' => ['glup si', 'glupo', 'los si', 'ne valjas', 'ne radis', 'idiot*', 'stupid', 'dumb', 'useless', 'you suck', 'dumm', 'nutzlos', 'estupido', 'inutil', 'stupide', 'nul',
            'stupido', 'inutile', 'burro', 'hulye', 'tehetetlen', 'tupoj', 'glupyj', 'bezveze', 'smece', 'sranje'],
        'joke' => ['vic', 'ispricaj vic', 'reci vic', 'nasmej me', 'nasmij me', 'joke', 'tell me a joke', 'make me laugh', 'witz', 'erzahl einen witz', 'chiste', 'cuentame un chiste', 'blague',
            'raconte une blague', 'barzelletta', 'piada', 'conta uma piada', 'vicc', 'mondj egy viccet', 'anekdot', 'shutk*'],
        'love' => ['volim te', 'volim i ja tebe', 'i love you', 'love you', 'ich liebe dich', 'te quiero', 'te amo', 'je t aime', 'ti amo', 'eu te amo', 'szeretlek', 'ja tebja ljublju', 'ljublju tebja'],
        'ok' => ['ok', 'okej', 'okay', 'oke', 'dobro', 'moze', 'vazi', 'vazi brate', 'u redu', 'jasno', 'aha', 'yes', 'yep', 'yeah', 'sure', 'alright', 'fine', 'gut', 'ja', 'genau', 'vale', 'si',
            'claro', 'd accord', 'oui', 'va bene', 'certo', 'sim', 'beleza', 'rendben', 'igen', 'oke', 'horosho', 'ladno', 'da'],
        'canyou' => ['sta mozes', 'sta znas', 'sta sve mozes', 'sta umes', 'sta umijes', 'kako radis', 'kako da te koristim', 'what can you do', 'what can you', 'how do you work', 'how to use',
            'help', 'pomoc', 'pomozi', 'pomozi mi', 'was kannst du', 'hilfe', 'que puedes hacer', 'ayuda', 'que sais tu faire', 'aide', 'cosa sai fare', 'aiuto', 'o que voce pode', 'ajuda',
            'mit tudsz', 'segits', 'segitseg', 'chto ty umeesh', 'pomogi', 'pomosch'],
    ];

    /** @return list<string> the intents of the sentence */
    public static function detect(string $norm): array
    {
        $out = [];
        $padded = ' ' . $norm . ' ';
        foreach (self::INTENTS as $intent => $phrases) {
            foreach ($phrases as $p) {
                $re = '/(^| )' . str_replace(['\*', ' '], ['[a-z0-9]*', ' +'], preg_quote($p, '/')) . '( |$)/';
                if (preg_match($re, $padded)) {
                    $out[] = $intent;
                    break;
                }
            }
        }

        return $out;
    }

    /** Is the whole sentence small talk (only words of these phrases and a few fillers)? */
    public static function onlyTalk(string $norm): bool
    {
        $rest = ' ' . $norm . ' ';
        foreach (self::INTENTS as $phrases) {
            foreach ($phrases as $p) {
                $re = '/(^| )' . str_replace(['\*', ' '], ['[a-z0-9]*', ' +'], preg_quote($p, '/')) . '(?= |$)/';
                $rest = (string) preg_replace($re, ' ', $rest);
            }
        }
        $fill = ['i', 'a', 'ti', 'te', 'me', 'mi', 'brate', 'bro', 'buddy', 'man', 'nexora', 'ai', 'bot', 'botu', 'asistente', 'assistant', 'friend', 'druze', 'drug', 'and', 'you', 'u',
            'there', 'again', 'opet', 'jos', 'jednom', 'mnogo', 'puno', 'very', 'so', 'much', 'really', 'stvarno', 'bas', 'zaista', 'je', 'to', 'this', 'that', 'is', 'it', 'its', 'ovo', 'sve',
            'zdravo', 'pa', 'eto', 'hm', 'hmm', 'oh', 'ah', 'lol', 'xd', 'haha', 'hahaha', 'zzsplit', 'dir', 'du', 'tu', 'vous', 'voi', 'voce', 'vi', 'ty', 'ok', 'na', 'za', 'sa'];
        $left = array_filter(explode(' ', trim(preg_replace('/\s+/', ' ', $rest))), fn (string $w): bool => $w !== '' && ! in_array($w, $fill, true));

        return count($left) === 0;
    }

    /** @return array<string, mixed> */
    public static function t(string $lang): array
    {
        $all = self::texts();
        $base = $all['en'];
        $t = $all[$lang === 'sr_cyrl' ? 'sr' : $lang] ?? $base;
        foreach ($base as $k => $v) {
            if (! isset($t[$k])) {
                $t[$k] = $v;
            } elseif (is_array($v) && is_array($t[$k]) && ! array_is_list($v)) {
                $t[$k] += $v;
            }
        }

        return $t;
    }

    /** One of the variants, chosen by the clock so repeated questions get other answers. */
    public static function pick(array|string $v): string
    {
        if (is_string($v)) {
            return $v;
        }

        return (string) $v[(int) (microtime(true) * 1000) % max(1, count($v))];
    }

    /** @return array<string, array<string, mixed>> */
    private static function texts(): array
    {
        return [
            'en' => [
                'hello_short' => ['Hi!', 'Hey!', 'Hello!'], 'suggest_taste' => ['Make something I like', 'Make it nice'], 'examples' => ['Dark theme with red and rounded corners', 'Glass cards and more glow', 'Turn off sign up', 'Shadow under the cards'],
                'greet' => ['Hi{name}! I am Nexora AI, the designer built into your theme. What should we change today?', 'Hey{name}! Ready when you are. Tell me how the panel should look, or what to switch on or off.', 'Hello{name}! Describe a look, a colour or a setting and I will do it right away.'],
                'howareyou' => ['I am great, thanks for asking{name}! Your panel and I are ready for a new look. What do you have in mind?', 'All good here, colours are fresh and corners are rounded. How can I help?'],
                'doing' => ['I am waiting for your next idea{name}. I can restyle the panel, switch settings, add CSS effects and remember what you like.', 'Polishing pixels in the background. Tell me what to change and I will show it in the preview.'],
                'who' => ['I am Nexora AI, the design assistant built into the Nexora theme. I run on your own server: no API key, nothing leaves it. I change colours, styles, every setting of the theme and Custom CSS, and I remember what you like.'],
                'thanks' => ['You are welcome{name}! Anything else?', 'Happy to help! Say if you want more changes.', 'Any time{name}. Do not forget to press Save when you like it.'],
                'bye' => ['See you{name}! Remember to press Save if you want to keep the changes.', 'Bye{name}! I will remember what you like for next time.'],
                'compliment' => ['Thank you{name}! I will remember that you like this.', 'Glad you like it! Press Save to keep it, or tell me what to polish next.'],
                'insult' => ['Sorry it is not right yet. Tell me what to change, for example "darker", "less glow" or "blue instead of red", and I will fix it.', 'Let us fix it together. What exactly do you not like?'],
                'joke' => ['Why did the designer break up with the colour wheel? Too many mixed signals.', 'I asked the sidebar to relax. Now it is floating.', 'There are 10 kinds of admins: those who use dark mode and those who will.'],
                'love' => ['That is sweet{name}! I like you too, and I like your panel even more when it is saved.', 'Aww. Let me show my love with a beautiful theme. What colour do you like?'],
                'ok' => ['Great{name}! What should I change next?', 'Okay! Tell me the next idea.'],
                'canyou' => ['I can: build a whole colour palette from one colour ("dark theme with red"), change styles (glass, minimal, gaming, rounded, sharp), use Looks and games (Minecraft, GTA), switch ANY setting ("turn off sign up", "language switcher off", "set the welcome title to “Hi”"), add CSS effects ("shadow under the cards", "animated background", "hide the footer") or your own CSS, and remember what you like ("I like blue", "what do you know about me?"). "undo", "reset" and "surprise me" work too.'],
                'unknown' => ['I did not get that one. Try for example "dark theme with red", "glass cards", "turn off sign up", "shadow under the cards" or "what can you do?".', 'Hmm, I am not sure what to change. Describe a look, a colour or a setting, for example "blue sidebar" or "hide the language switcher".'],
                'ask_which' => 'Which one do you mean: {list}?',
                'ask_option' => '"{label}" can be: {list}. Which one?',
                'ask_text' => 'What should "{label}" say? Write the new text in quotes, for example "Welcome!".',
                'ask_number' => 'Which value for "{label}"? It goes from {min} to {max}.',
                'ask_color' => 'Which colour should "{label}" be? For example "red" or "#ff3366".',
                'set_on' => '"{label}" on',
                'set_off' => '"{label}" off',
                'set_value' => '"{label}" → {value}',
                'css_added' => 'CSS effect: {name}',
                'css_removed' => 'CSS effect removed: {name}',
                'css_cleared' => 'all CSS of Nexora AI removed (your own Custom CSS stays)',
                'css_pasted' => 'your CSS added to Custom CSS',
                'name_saved' => ['Nice to meet you, {name}! I will remember your name.', 'Got it, {name}. Nice to meet you!'],
                'remembered' => 'Got it, I will remember that you like: {list}. Say "make something I like" any time.',
                'remembered_dislike' => 'Noted, I will avoid: {list}.',
                'remember_what' => 'What should I remember? For example "I like blue and rounded corners" or "I do not like neon".',
                'memory_list' => 'Here is what I know{name}. You like: {likes}.',
                'memory_dislikes' => ' You do not like: {list}.',
                'memory_empty' => 'I do not know your taste yet. Keep the changes you like, undo the others, or tell me "I like blue", and I will learn.',
                'forgot' => 'Done, I forgot everything about your taste. Fresh start!',
                'taste' => 'Made for your taste:',
                'taste_new' => 'I do not know your taste yet, so here is an idea:',
                'fav_color' => 'your favourite colour {hex}',
                'and_more' => 'and more',
                'colors' => ['red' => 'red', 'crimson' => 'crimson', 'maroon' => 'maroon', 'orange' => 'orange', 'amber' => 'amber', 'yellow' => 'yellow', 'gold' => 'gold', 'lime' => 'lime',
                    'green' => 'green', 'emerald' => 'emerald', 'mint' => 'mint', 'teal' => 'teal', 'turquoise' => 'turquoise', 'cyan' => 'cyan', 'sky' => 'sky blue', 'blue' => 'blue',
                    'navy' => 'navy', 'indigo' => 'indigo', 'purple' => 'purple', 'lavender' => 'lavender', 'magenta' => 'magenta', 'pink' => 'pink', 'rose' => 'rose', 'coral' => 'coral',
                    'peach' => 'peach', 'brown' => 'brown', 'beige' => 'beige', 'white' => 'white', 'black' => 'black', 'gray' => 'grey', 'silver' => 'silver'],
                'color_word' => 'colour {name}',
            ],
            'sr' => [
                'hello_short' => ['Ćao!', 'Zdravo!', 'Hej!'], 'suggest_taste' => ['Napravi nešto što volim', 'Napravi nešto lepo'], 'examples' => ['Tamna tema sa crvenom i zaobljenim ivicama', 'Staklene kartice i jači sjaj', 'Isključi registraciju', 'Senka na karticama'],
                'greet' => ['Ćao{name}! Ja sam Nexora AI, dizajner ugrađen u tvoju temu. Šta menjamo danas?', 'Zdravo{name}! Tu sam. Reci mi kako panel treba da izgleda ili šta da uključim ili isključim.', 'Hej{name}! Opiši izgled, boju ili podešavanje i odmah ću to uraditi.'],
                'howareyou' => ['Odlično sam, hvala što pitaš{name}! Panel i ja smo spremni za novi izgled. Šta imaš na umu?', 'Sve je super, boje su sveže, ivice zaobljene. Kako mogu da pomognem?'],
                'doing' => ['Čekam tvoju sledeću ideju{name}. Mogu da promenim izgled panela, bilo koje podešavanje, dodam CSS efekte i zapamtim šta voliš.', 'Sređujem piksele u pozadini. Reci šta da promenim i pokazaću ti u pregledu.'],
                'who' => ['Ja sam Nexora AI, dizajn asistent ugrađen u Nexora temu. Radim na tvom serveru: bez API ključa i ništa ne izlazi napolje. Menjam boje, stilove, sva podešavanja teme i Custom CSS, i pamtim šta voliš.'],
                'thanks' => ['Nema na čemu{name}! Još nešto?', 'Drago mi je! Reci ako hoćeš još promena.', 'Uvek{name}. Ne zaboravi Save kad ti se svidi.'],
                'bye' => ['Vidimo se{name}! Klikni Save ako želiš da sačuvaš promene.', 'Ćao{name}! Zapamtiću šta voliš za sledeći put.'],
                'compliment' => ['Hvala{name}! Zapamtiću da ti se ovo sviđa.', 'Drago mi je da ti se sviđa! Klikni Save da sačuvaš ili reci šta još da doteram.'],
                'insult' => ['Izvini, još nije kako treba. Reci šta da promenim, na primer "tamnije", "manje sjaja" ili "plava umesto crvene", i ispraviću.', 'Hajde da to sredimo zajedno. Šta tačno ti se ne sviđa?'],
                'joke' => ['Zašto je dizajner raskinuo sa paletom boja? Previše mešanih signala.', 'Rekao sam sidebaru da se opusti. Sad pluta.', 'Postoje dve vrste admina: oni koji koriste tamni režim i oni koji će tek početi.'],
                'love' => ['Baš lepo{name}! I ti meni, a panel mi se još više sviđa kad je sačuvan.', 'Joj. Da ti pokažem ljubav lepom temom? Koju boju voliš?'],
                'ok' => ['Super{name}! Šta sledeće menjamo?', 'Važi! Reci sledeću ideju.'],
                'canyou' => ['Mogu: da napravim celu paletu od jedne boje ("tamna tema sa crvenom"), menjam stilove (staklo, minimalno, gaming, zaobljeno, oštro), koristim izglede i igre (Minecraft, GTA), menjam BILO KOJE podešavanje ("isključi registraciju", "sakrij promenu jezika", "naslov dobrodošlice „Zdravo“"), dodam CSS efekte ("senka na karticama", "animirana pozadina", "sakrij futer") ili tvoj CSS, i pamtim šta voliš ("volim plavu", "šta znaš o meni?"). Rade i "vrati", "resetuj" i "iznenadi me".'],
                'unknown' => ['Nisam to razumeo. Probaj na primer "tamna tema sa crvenom", "staklene kartice", "isključi registraciju", "senka na karticama" ili "šta možeš?".', 'Hmm, nisam siguran šta da promenim. Opiši izgled, boju ili podešavanje, na primer "plavi sidebar" ili "sakrij promenu jezika".'],
                'ask_which' => 'Koje od ovih misliš: {list}?',
                'ask_option' => '"{label}" može biti: {list}. Koje?',
                'ask_text' => 'Šta treba da piše u "{label}"? Napiši novi tekst pod navodnicima, na primer "Dobrodošli!".',
                'ask_number' => 'Koju vrednost za "{label}"? Ide od {min} do {max}.',
                'ask_color' => 'Koja boja za "{label}"? Na primer "crvena" ili "#ff3366".',
                'set_on' => '"{label}" uključeno',
                'set_off' => '"{label}" isključeno',
                'set_value' => '"{label}" → {value}',
                'css_added' => 'CSS efekat: {name}',
                'css_removed' => 'uklonjen CSS efekat: {name}',
                'css_cleared' => 'uklonjen sav CSS od Nexora AI (tvoj Custom CSS ostaje)',
                'css_pasted' => 'tvoj CSS je dodat u Custom CSS',
                'name_saved' => ['Drago mi je, {name}! Zapamtiću tvoje ime.', 'Važi, {name}. Drago mi je!'],
                'remembered' => 'Važi, zapamtiću da voliš: {list}. Reci "napravi nešto što volim" kad god hoćeš.',
                'remembered_dislike' => 'Zapamćeno, izbegavaću: {list}.',
                'remember_what' => 'Šta da zapamtim? Na primer "volim plavu i zaobljene ivice" ili "ne volim neon".',
                'memory_list' => 'Evo šta znam{name}. Voliš: {likes}.',
                'memory_dislikes' => ' Ne voliš: {list}.',
                'memory_empty' => 'Još ne znam tvoj ukus. Zadrži promene koje ti se sviđaju, vrati ostale ili mi reci "volim plavu" i naučiću.',
                'forgot' => 'Gotovo, zaboravio sam sve o tvom ukusu. Krećemo ispočetka!',
                'taste' => 'Napravljeno po tvom ukusu:',
                'taste_new' => 'Još ne znam tvoj ukus, pa evo jedne ideje:',
                'fav_color' => 'tvoja omiljena boja {hex}',
                'and_more' => 'i još',
                'colors' => ['red' => 'crvena', 'crimson' => 'krvavo crvena', 'maroon' => 'bordo', 'orange' => 'narandžasta', 'amber' => 'ćilibar', 'yellow' => 'žuta', 'gold' => 'zlatna', 'lime' => 'limeta',
                    'green' => 'zelena', 'emerald' => 'smaragdna', 'mint' => 'mint', 'teal' => 'petrolej', 'turquoise' => 'tirkizna', 'cyan' => 'cijan', 'sky' => 'nebo plava', 'blue' => 'plava',
                    'navy' => 'teget', 'indigo' => 'indigo', 'purple' => 'ljubičasta', 'lavender' => 'lavanda', 'magenta' => 'magenta', 'pink' => 'roze', 'rose' => 'ruža', 'coral' => 'koral',
                    'peach' => 'breskva', 'brown' => 'braon', 'beige' => 'bež', 'white' => 'bela', 'black' => 'crna', 'gray' => 'siva', 'silver' => 'srebrna'],
                'color_word' => 'boja {name}',
            ],
            'de' => [
                'hello_short' => ['Hallo!', 'Hey!'], 'suggest_taste' => ['Mach etwas, das ich mag'], 'examples' => ['Dunkles Design mit Rot und runden Ecken', 'Glas-Karten', 'Registrierung aus', 'Schatten unter den Karten'],
                'greet' => ['Hallo{name}! Ich bin Nexora AI, der Designer in deinem Theme. Was ändern wir heute?', 'Hey{name}! Sag mir, wie das Panel aussehen soll oder was ich ein- oder ausschalten soll.'],
                'howareyou' => ['Mir geht es super, danke{name}! Das Panel ist bereit für einen neuen Look. Was hast du vor?'],
                'doing' => ['Ich warte auf deine nächste Idee{name}. Ich kann das Panel umgestalten, jede Einstellung ändern, CSS-Effekte hinzufügen und mir merken, was du magst.'],
                'who' => ['Ich bin Nexora AI, der Design-Assistent im Nexora Theme. Ich laufe auf deinem eigenen Server: ohne API-Schlüssel, nichts verlässt ihn. Ich ändere Farben, Stile, jede Einstellung und Custom CSS und merke mir, was du magst.'],
                'thanks' => ['Gern geschehen{name}! Noch etwas?', 'Immer gern! Vergiss nicht zu speichern (Save).'],
                'bye' => ['Bis bald{name}! Mit Save speicherst du die Änderungen.', 'Tschüss{name}! Ich merke mir, was du magst.'],
                'compliment' => ['Danke{name}! Ich merke mir, dass dir das gefällt.', 'Freut mich! Mit Save speichern, oder sag mir, was ich noch verfeinern soll.'],
                'insult' => ['Tut mir leid, das passt noch nicht. Sag mir, was ich ändern soll, z. B. "dunkler", "weniger Leuchten" oder "blau statt rot".'],
                'joke' => ['Warum hat der Designer mit dem Farbkreis Schluss gemacht? Zu viele gemischte Signale.', 'Ich habe der Seitenleiste gesagt, sie soll sich entspannen. Jetzt schwebt sie.'],
                'love' => ['Wie lieb{name}! Ich mag dich auch, und dein Panel noch mehr, wenn es gespeichert ist.'],
                'ok' => ['Super{name}! Was ändern wir als Nächstes?'],
                'canyou' => ['Ich kann: aus einer Farbe eine ganze Palette bauen ("dunkles Design mit Rot"), Stile ändern (Glas, minimal, Gaming, rund, eckig), Looks und Spiele nutzen (Minecraft, GTA), JEDE Einstellung ändern ("Registrierung aus", "Sprachumschalter ausblenden", "Willkommenstitel „Hallo“"), CSS-Effekte hinzufügen ("Schatten unter den Karten", "animierter Hintergrund", "Fußzeile ausblenden") oder dein CSS, und mir merken, was du magst ("ich mag Blau"). Auch "rückgängig", "reset" und "überrasch mich".'],
                'unknown' => ['Das habe ich nicht verstanden. Versuch z. B. "dunkles Design mit Rot", "Glas-Karten", "Registrierung aus" oder "was kannst du?".'],
                'ask_which' => 'Welche meinst du: {list}?', 'ask_option' => '"{label}" kann sein: {list}. Welche?', 'ask_text' => 'Was soll in "{label}" stehen? Schreib den Text in Anführungszeichen, z. B. "Willkommen!".',
                'ask_number' => 'Welcher Wert für "{label}"? Von {min} bis {max}.', 'ask_color' => 'Welche Farbe für "{label}"? Z. B. "rot" oder "#ff3366".',
                'set_on' => '"{label}" an', 'set_off' => '"{label}" aus', 'set_value' => '"{label}" → {value}', 'css_added' => 'CSS-Effekt: {name}', 'css_removed' => 'CSS-Effekt entfernt: {name}',
                'css_cleared' => 'alles CSS von Nexora AI entfernt (dein eigenes Custom CSS bleibt)', 'css_pasted' => 'dein CSS wurde zu Custom CSS hinzugefügt',
                'name_saved' => ['Freut mich, {name}! Ich merke mir deinen Namen.'], 'remembered' => 'Alles klar, ich merke mir, dass du magst: {list}.', 'remembered_dislike' => 'Notiert, ich vermeide: {list}.',
                'remember_what' => 'Was soll ich mir merken? Z. B. "ich mag Blau und runde Ecken".', 'memory_list' => 'Das weiß ich{name}. Du magst: {likes}.', 'memory_dislikes' => ' Du magst nicht: {list}.',
                'memory_empty' => 'Ich kenne deinen Geschmack noch nicht. Behalte, was dir gefällt, mach den Rest rückgängig oder sag "ich mag Blau".', 'forgot' => 'Erledigt, ich habe alles über deinen Geschmack vergessen.',
                'taste' => 'Nach deinem Geschmack:', 'taste_new' => 'Ich kenne deinen Geschmack noch nicht, hier eine Idee:', 'fav_color' => 'deine Lieblingsfarbe {hex}', 'and_more' => 'und mehr',
                'colors' => ['red' => 'Rot', 'orange' => 'Orange', 'yellow' => 'Gelb', 'gold' => 'Gold', 'green' => 'Grün', 'cyan' => 'Cyan', 'blue' => 'Blau', 'navy' => 'Marineblau', 'purple' => 'Lila', 'pink' => 'Pink', 'brown' => 'Braun', 'white' => 'Weiß', 'black' => 'Schwarz', 'gray' => 'Grau', 'silver' => 'Silber', 'turquoise' => 'Türkis'],
                'color_word' => 'Farbe {name}',
            ],
            'es' => [
                'hello_short' => ['¡Hola!', '¡Hey!'], 'suggest_taste' => ['Haz algo a mi gusto'], 'examples' => ['Tema oscuro con rojo y esquinas redondeadas', 'Tarjetas de vidrio', 'Desactiva el registro', 'Sombra en las tarjetas'],
                'greet' => ['¡Hola{name}! Soy Nexora AI, el diseñador integrado en tu tema. ¿Qué cambiamos hoy?', '¡Hey{name}! Dime cómo debe verse el panel o qué activar o desactivar.'],
                'howareyou' => ['¡Muy bien, gracias{name}! El panel está listo para un nuevo estilo. ¿Qué tienes en mente?'],
                'doing' => ['Esperando tu próxima idea{name}. Puedo rediseñar el panel, cambiar cualquier ajuste, añadir efectos CSS y recordar lo que te gusta.'],
                'who' => ['Soy Nexora AI, el asistente de diseño integrado en el tema Nexora. Funciono en tu propio servidor: sin clave API, nada sale de él. Cambio colores, estilos, cualquier ajuste y el Custom CSS, y recuerdo lo que te gusta.'],
                'thanks' => ['¡De nada{name}! ¿Algo más?', '¡Con gusto! No olvides pulsar Save.'],
                'bye' => ['¡Hasta luego{name}! Pulsa Save para guardar los cambios.'],
                'compliment' => ['¡Gracias{name}! Recordaré que esto te gusta.'], 'insult' => ['Perdón, aún no está bien. Dime qué cambiar, por ejemplo "más oscuro", "menos brillo" o "azul en vez de rojo".'],
                'joke' => ['¿Por qué el diseñador dejó la rueda de colores? Demasiadas señales mezcladas.'], 'love' => ['¡Qué lindo{name}! Yo también te aprecio, y tu panel aún más cuando está guardado.'],
                'ok' => ['¡Genial{name}! ¿Qué cambiamos ahora?'],
                'canyou' => ['Puedo: crear una paleta completa con un color ("tema oscuro con rojo"), cambiar estilos (vidrio, minimalista, gaming, redondeado), usar looks y juegos (Minecraft, GTA), cambiar CUALQUIER ajuste ("desactiva el registro", "oculta el selector de idioma"), añadir efectos CSS ("sombra en las tarjetas", "fondo animado") o tu CSS, y recordar lo que te gusta ("me gusta el azul"). También "deshacer", "reset" y "sorpréndeme".'],
                'unknown' => ['No lo entendí. Prueba "tema oscuro con rojo", "tarjetas de vidrio", "desactiva el registro" o "¿qué puedes hacer?".'],
                'ask_which' => '¿Cuál quieres decir: {list}?', 'ask_option' => '"{label}" puede ser: {list}. ¿Cuál?', 'ask_text' => '¿Qué debe decir "{label}"? Escribe el texto entre comillas, por ejemplo "¡Bienvenido!".',
                'ask_number' => '¿Qué valor para "{label}"? De {min} a {max}.', 'ask_color' => '¿Qué color para "{label}"? Por ejemplo "rojo" o "#ff3366".',
                'set_on' => '"{label}" activado', 'set_off' => '"{label}" desactivado', 'set_value' => '"{label}" → {value}', 'css_added' => 'efecto CSS: {name}', 'css_removed' => 'efecto CSS quitado: {name}',
                'css_cleared' => 'quitado todo el CSS de Nexora AI (tu Custom CSS se queda)', 'css_pasted' => 'tu CSS añadido al Custom CSS', 'name_saved' => ['¡Encantado, {name}! Recordaré tu nombre.'],
                'remembered' => 'Entendido, recordaré que te gusta: {list}.', 'remembered_dislike' => 'Anotado, evitaré: {list}.', 'remember_what' => '¿Qué debo recordar? Por ejemplo "me gusta el azul".',
                'memory_list' => 'Esto es lo que sé{name}. Te gusta: {likes}.', 'memory_dislikes' => ' No te gusta: {list}.', 'memory_empty' => 'Aún no conozco tu gusto. Conserva lo que te guste, deshaz lo demás o dime "me gusta el azul".',
                'forgot' => 'Hecho, olvidé todo sobre tu gusto.', 'taste' => 'Hecho a tu gusto:', 'taste_new' => 'Aún no conozco tu gusto, aquí tienes una idea:', 'fav_color' => 'tu color favorito {hex}', 'and_more' => 'y más',
                'colors' => ['red' => 'rojo', 'orange' => 'naranja', 'yellow' => 'amarillo', 'gold' => 'dorado', 'green' => 'verde', 'blue' => 'azul', 'purple' => 'morado', 'pink' => 'rosa', 'brown' => 'marrón', 'white' => 'blanco', 'black' => 'negro', 'gray' => 'gris', 'silver' => 'plateado', 'turquoise' => 'turquesa', 'cyan' => 'cian'],
                'color_word' => 'color {name}',
            ],
            'fr' => [
                'hello_short' => ['Salut !', 'Bonjour !'], 'suggest_taste' => ['Fais quelque chose à mon goût'], 'examples' => ['Thème sombre avec du rouge et des coins arrondis', 'Cartes en verre', 'Désactive l\'inscription', 'Ombre sous les cartes'],
                'greet' => ['Salut{name} ! Je suis Nexora AI, le designer intégré à ton thème. On change quoi aujourd\'hui ?', 'Bonjour{name} ! Dis-moi à quoi le panel doit ressembler ou quoi activer.'],
                'howareyou' => ['Très bien, merci{name} ! Le panel est prêt pour un nouveau look. Tu as une idée ?'],
                'doing' => ['J\'attends ta prochaine idée{name}. Je peux relooker le panel, changer n\'importe quel réglage, ajouter des effets CSS et retenir ce que tu aimes.'],
                'who' => ['Je suis Nexora AI, l\'assistant de design intégré au thème Nexora. Je tourne sur ton propre serveur : sans clé API, rien ne sort. Je change les couleurs, les styles, tous les réglages et le Custom CSS, et je retiens ce que tu aimes.'],
                'thanks' => ['Avec plaisir{name} ! Autre chose ?'], 'bye' => ['À bientôt{name} ! Clique sur Save pour garder les changements.'],
                'compliment' => ['Merci{name} ! Je retiens que tu aimes ça.'], 'insult' => ['Désolé, ce n\'est pas encore ça. Dis-moi quoi changer, par exemple "plus sombre", "moins de lueur" ou "bleu au lieu de rouge".'],
                'joke' => ['Pourquoi le designer a quitté le cercle chromatique ? Trop de signaux mélangés.'], 'love' => ['C\'est gentil{name} ! Moi aussi, et ton panel encore plus une fois enregistré.'],
                'ok' => ['Super{name} ! On change quoi ensuite ?'],
                'canyou' => ['Je peux : créer une palette complète à partir d\'une couleur ("thème sombre avec du rouge"), changer le style (verre, minimal, gaming, arrondi), utiliser des looks et jeux (Minecraft, GTA), changer N\'IMPORTE QUEL réglage ("désactive l\'inscription", "cache le sélecteur de langue"), ajouter des effets CSS ("ombre sous les cartes", "fond animé") ou ton CSS, et retenir ce que tu aimes ("j\'aime le bleu"). Aussi "annuler", "reset" et "surprends-moi".'],
                'unknown' => ['Je n\'ai pas compris. Essaie "thème sombre avec du rouge", "cartes en verre", "désactive l\'inscription" ou "que sais-tu faire ?".'],
                'ask_which' => 'Lequel veux-tu dire : {list} ?', 'ask_option' => '"{label}" peut être : {list}. Lequel ?', 'ask_text' => 'Que doit afficher "{label}" ? Écris le texte entre guillemets, par exemple "Bienvenue !".',
                'ask_number' => 'Quelle valeur pour "{label}" ? De {min} à {max}.', 'ask_color' => 'Quelle couleur pour "{label}" ? Par exemple "rouge" ou "#ff3366".',
                'set_on' => '"{label}" activé', 'set_off' => '"{label}" désactivé', 'set_value' => '"{label}" → {value}', 'css_added' => 'effet CSS : {name}', 'css_removed' => 'effet CSS retiré : {name}',
                'css_cleared' => 'tout le CSS de Nexora AI retiré (ton Custom CSS reste)', 'css_pasted' => 'ton CSS ajouté au Custom CSS', 'name_saved' => ['Enchanté, {name} ! Je retiens ton prénom.'],
                'remembered' => 'Compris, je retiens que tu aimes : {list}.', 'remembered_dislike' => 'Noté, j\'éviterai : {list}.', 'remember_what' => 'Que dois-je retenir ? Par exemple "j\'aime le bleu".',
                'memory_list' => 'Voici ce que je sais{name}. Tu aimes : {likes}.', 'memory_dislikes' => ' Tu n\'aimes pas : {list}.', 'memory_empty' => 'Je ne connais pas encore tes goûts. Garde ce qui te plaît, annule le reste ou dis "j\'aime le bleu".',
                'forgot' => 'C\'est fait, j\'ai tout oublié de tes goûts.', 'taste' => 'Fait selon tes goûts :', 'taste_new' => 'Je ne connais pas encore tes goûts, voici une idée :', 'fav_color' => 'ta couleur préférée {hex}', 'and_more' => 'et plus',
                'colors' => ['red' => 'rouge', 'orange' => 'orange', 'yellow' => 'jaune', 'gold' => 'doré', 'green' => 'vert', 'blue' => 'bleu', 'purple' => 'violet', 'pink' => 'rose', 'brown' => 'marron', 'white' => 'blanc', 'black' => 'noir', 'gray' => 'gris', 'silver' => 'argent', 'turquoise' => 'turquoise', 'cyan' => 'cyan'],
                'color_word' => 'couleur {name}',
            ],
            'it' => [
                'hello_short' => ['Ciao!', 'Ehi!'], 'suggest_taste' => ['Fai qualcosa secondo i miei gusti'], 'examples' => ['Tema scuro con rosso e angoli arrotondati', 'Schede in vetro', 'Disattiva la registrazione', 'Ombra sotto le schede'],
                'greet' => ['Ciao{name}! Sono Nexora AI, il designer integrato nel tuo tema. Cosa cambiamo oggi?', 'Ehi{name}! Dimmi come deve apparire il pannello o cosa attivare.'],
                'howareyou' => ['Benissimo, grazie{name}! Il pannello è pronto per un nuovo look. Cosa hai in mente?'],
                'doing' => ['Aspetto la tua prossima idea{name}. Posso ridisegnare il pannello, cambiare qualsiasi impostazione, aggiungere effetti CSS e ricordare cosa ti piace.'],
                'who' => ['Sono Nexora AI, l\'assistente di design integrato nel tema Nexora. Funziono sul tuo server: nessuna chiave API, nulla esce. Cambio colori, stili, tutte le impostazioni e il Custom CSS, e ricordo cosa ti piace.'],
                'thanks' => ['Prego{name}! Altro?'], 'bye' => ['A presto{name}! Premi Save per salvare le modifiche.'], 'compliment' => ['Grazie{name}! Ricorderò che ti piace.'],
                'insult' => ['Scusa, non è ancora giusto. Dimmi cosa cambiare, ad esempio "più scuro", "meno bagliore" o "blu invece di rosso".'],
                'joke' => ['Perché il designer ha lasciato la ruota dei colori? Troppi segnali misti.'], 'love' => ['Che dolce{name}! Anch\'io, e il tuo pannello ancora di più quando è salvato.'], 'ok' => ['Ottimo{name}! Cosa cambiamo adesso?'],
                'canyou' => ['Posso: creare un\'intera palette da un colore ("tema scuro con rosso"), cambiare stile (vetro, minimal, gaming, arrotondato), usare look e giochi (Minecraft, GTA), cambiare QUALSIASI impostazione ("disattiva la registrazione", "nascondi il selettore lingua"), aggiungere effetti CSS ("ombra sotto le schede", "sfondo animato") o il tuo CSS, e ricordare cosa ti piace ("mi piace il blu"). Anche "annulla", "reset" e "sorprendimi".'],
                'unknown' => ['Non ho capito. Prova "tema scuro con rosso", "schede in vetro", "disattiva la registrazione" o "cosa sai fare?".'],
                'ask_which' => 'Quale intendi: {list}?', 'ask_option' => '"{label}" può essere: {list}. Quale?', 'ask_text' => 'Cosa deve dire "{label}"? Scrivi il testo tra virgolette, ad esempio "Benvenuto!".',
                'ask_number' => 'Quale valore per "{label}"? Da {min} a {max}.', 'ask_color' => 'Quale colore per "{label}"? Ad esempio "rosso" o "#ff3366".',
                'set_on' => '"{label}" attivo', 'set_off' => '"{label}" disattivato', 'set_value' => '"{label}" → {value}', 'css_added' => 'effetto CSS: {name}', 'css_removed' => 'effetto CSS rimosso: {name}',
                'css_cleared' => 'rimosso tutto il CSS di Nexora AI (il tuo Custom CSS resta)', 'css_pasted' => 'il tuo CSS aggiunto al Custom CSS', 'name_saved' => ['Piacere, {name}! Ricorderò il tuo nome.'],
                'remembered' => 'Capito, ricorderò che ti piace: {list}.', 'remembered_dislike' => 'Annotato, eviterò: {list}.', 'remember_what' => 'Cosa devo ricordare? Ad esempio "mi piace il blu".',
                'memory_list' => 'Ecco cosa so{name}. Ti piace: {likes}.', 'memory_dislikes' => ' Non ti piace: {list}.', 'memory_empty' => 'Non conosco ancora i tuoi gusti. Tieni ciò che ti piace, annulla il resto o dimmi "mi piace il blu".',
                'forgot' => 'Fatto, ho dimenticato tutto dei tuoi gusti.', 'taste' => 'Fatto secondo i tuoi gusti:', 'taste_new' => 'Non conosco ancora i tuoi gusti, ecco un\'idea:', 'fav_color' => 'il tuo colore preferito {hex}', 'and_more' => 'e altro',
                'colors' => ['red' => 'rosso', 'orange' => 'arancione', 'yellow' => 'giallo', 'gold' => 'oro', 'green' => 'verde', 'blue' => 'blu', 'purple' => 'viola', 'pink' => 'rosa', 'brown' => 'marrone', 'white' => 'bianco', 'black' => 'nero', 'gray' => 'grigio', 'silver' => 'argento', 'turquoise' => 'turchese', 'cyan' => 'ciano'],
                'color_word' => 'colore {name}',
            ],
            'pt' => [
                'hello_short' => ['Olá!', 'Oi!'], 'suggest_taste' => ['Faça algo do meu gosto'], 'examples' => ['Tema escuro com vermelho e cantos arredondados', 'Cartões de vidro', 'Desative o cadastro', 'Sombra nos cartões'],
                'greet' => ['Olá{name}! Sou o Nexora AI, o designer integrado ao seu tema. O que mudamos hoje?', 'Oi{name}! Diga como o painel deve ficar ou o que ligar ou desligar.'],
                'howareyou' => ['Estou ótimo, obrigado{name}! O painel está pronto para um novo visual. O que você tem em mente?'],
                'doing' => ['Esperando sua próxima ideia{name}. Posso redesenhar o painel, mudar qualquer configuração, adicionar efeitos CSS e lembrar do que você gosta.'],
                'who' => ['Sou o Nexora AI, o assistente de design integrado ao tema Nexora. Rodo no seu próprio servidor: sem chave de API, nada sai dele. Mudo cores, estilos, todas as configurações e o Custom CSS, e lembro do que você gosta.'],
                'thanks' => ['De nada{name}! Mais alguma coisa?'], 'bye' => ['Até logo{name}! Clique em Save para guardar as mudanças.'], 'compliment' => ['Obrigado{name}! Vou lembrar que você gosta disso.'],
                'insult' => ['Desculpe, ainda não está certo. Diga o que mudar, por exemplo "mais escuro", "menos brilho" ou "azul em vez de vermelho".'],
                'joke' => ['Por que o designer terminou com o círculo cromático? Sinais misturados demais.'], 'love' => ['Que fofo{name}! Eu também, e gosto ainda mais do seu painel salvo.'], 'ok' => ['Ótimo{name}! O que mudamos agora?'],
                'canyou' => ['Posso: criar uma paleta inteira com uma cor ("tema escuro com vermelho"), mudar estilos (vidro, minimalista, gaming, arredondado), usar looks e jogos (Minecraft, GTA), mudar QUALQUER configuração ("desative o cadastro", "esconda o seletor de idioma"), adicionar efeitos CSS ("sombra nos cartões", "fundo animado") ou o seu CSS, e lembrar do que você gosta ("eu gosto de azul"). Também "desfazer", "reset" e "surpreenda-me".'],
                'unknown' => ['Não entendi. Tente "tema escuro com vermelho", "cartões de vidro", "desative o cadastro" ou "o que você pode fazer?".'],
                'ask_which' => 'Qual você quer dizer: {list}?', 'ask_option' => '"{label}" pode ser: {list}. Qual?', 'ask_text' => 'O que "{label}" deve dizer? Escreva o texto entre aspas, por exemplo "Bem-vindo!".',
                'ask_number' => 'Qual valor para "{label}"? De {min} a {max}.', 'ask_color' => 'Qual cor para "{label}"? Por exemplo "vermelho" ou "#ff3366".',
                'set_on' => '"{label}" ligado', 'set_off' => '"{label}" desligado', 'set_value' => '"{label}" → {value}', 'css_added' => 'efeito CSS: {name}', 'css_removed' => 'efeito CSS removido: {name}',
                'css_cleared' => 'todo o CSS do Nexora AI removido (seu Custom CSS fica)', 'css_pasted' => 'seu CSS adicionado ao Custom CSS', 'name_saved' => ['Prazer, {name}! Vou lembrar do seu nome.'],
                'remembered' => 'Entendido, vou lembrar que você gosta de: {list}.', 'remembered_dislike' => 'Anotado, vou evitar: {list}.', 'remember_what' => 'O que devo lembrar? Por exemplo "eu gosto de azul".',
                'memory_list' => 'Isto é o que eu sei{name}. Você gosta de: {likes}.', 'memory_dislikes' => ' Você não gosta de: {list}.', 'memory_empty' => 'Ainda não conheço seu gosto. Mantenha o que gostar, desfaça o resto ou diga "eu gosto de azul".',
                'forgot' => 'Pronto, esqueci tudo sobre o seu gosto.', 'taste' => 'Feito do seu gosto:', 'taste_new' => 'Ainda não conheço seu gosto, aqui vai uma ideia:', 'fav_color' => 'sua cor favorita {hex}', 'and_more' => 'e mais',
                'colors' => ['red' => 'vermelho', 'orange' => 'laranja', 'yellow' => 'amarelo', 'gold' => 'dourado', 'green' => 'verde', 'blue' => 'azul', 'purple' => 'roxo', 'pink' => 'rosa', 'brown' => 'marrom', 'white' => 'branco', 'black' => 'preto', 'gray' => 'cinza', 'silver' => 'prata', 'turquoise' => 'turquesa', 'cyan' => 'ciano'],
                'color_word' => 'cor {name}',
            ],
            'hu' => [
                'hello_short' => ['Szia!', 'Helló!'], 'suggest_taste' => ['Csinálj valamit az ízlésem szerint'], 'examples' => ['Sötét téma pirossal és kerek sarkokkal', 'Üveg kártyák', 'Regisztráció ki', 'Árnyék a kártyák alatt'],
                'greet' => ['Szia{name}! Nexora AI vagyok, a témádba épített tervező. Mit változtassunk ma?', 'Helló{name}! Mondd, hogyan nézzen ki a panel, vagy mit kapcsoljak be vagy ki.'],
                'howareyou' => ['Remekül, köszönöm{name}! A panel kész egy új kinézetre. Mire gondolsz?'],
                'doing' => ['A következő ötletedre várok{name}. Át tudom alakítani a panelt, bármelyik beállítást módosítom, CSS effekteket adok hozzá, és megjegyzem, mit szeretsz.'],
                'who' => ['Nexora AI vagyok, a Nexora témába épített tervező asszisztens. A saját szervereden futok: API kulcs nélkül, semmi nem hagyja el. Színeket, stílusokat, minden beállítást és a Custom CSS-t módosítom, és megjegyzem, mit szeretsz.'],
                'thanks' => ['Szívesen{name}! Még valami?'], 'bye' => ['Viszlát{name}! A Save gombbal mented a változásokat.'], 'compliment' => ['Köszönöm{name}! Megjegyzem, hogy ez tetszik.'],
                'insult' => ['Bocsi, még nem az igazi. Mondd, mit változtassak, például "sötétebb", "kevesebb ragyogás" vagy "kék piros helyett".'],
                'joke' => ['Miért szakított a tervező a színkörrel? Túl sok vegyes jelzés.'], 'love' => ['De aranyos{name}! Én is kedvellek, és a paneledet még jobban, ha el van mentve.'], 'ok' => ['Szuper{name}! Mit változtassunk most?'],
                'canyou' => ['Tudok: egy színből teljes palettát készíteni ("sötét téma pirossal"), stílust váltani (üveg, minimál, gaming, kerek), stílusokat és játékokat használni (Minecraft, GTA), BÁRMELYIK beállítást módosítani ("regisztráció ki", "nyelvválasztó elrejtése"), CSS effekteket hozzáadni ("árnyék a kártyák alatt", "animált háttér") vagy a te CSS-edet, és megjegyezni, mit szeretsz ("szeretem a kéket"). A "visszavonás", "reset" és "lepj meg" is megy.'],
                'unknown' => ['Ezt nem értettem. Próbáld: "sötét téma pirossal", "üveg kártyák", "regisztráció ki" vagy "mit tudsz?".'],
                'ask_which' => 'Melyikre gondolsz: {list}?', 'ask_option' => '"{label}" lehet: {list}. Melyik?', 'ask_text' => 'Mi legyen a(z) "{label}" szövege? Írd idézőjelbe, például "Üdv!".',
                'ask_number' => 'Milyen érték legyen a(z) "{label}"? {min} és {max} között.', 'ask_color' => 'Milyen színű legyen a(z) "{label}"? Például "piros" vagy "#ff3366".',
                'set_on' => '"{label}" bekapcsolva', 'set_off' => '"{label}" kikapcsolva', 'set_value' => '"{label}" → {value}', 'css_added' => 'CSS effekt: {name}', 'css_removed' => 'CSS effekt eltávolítva: {name}',
                'css_cleared' => 'a Nexora AI minden CSS-e eltávolítva (a saját Custom CSS-ed marad)', 'css_pasted' => 'a CSS-ed hozzáadva a Custom CSS-hez', 'name_saved' => ['Örülök, {name}! Megjegyzem a neved.'],
                'remembered' => 'Rendben, megjegyzem, hogy szereted: {list}.', 'remembered_dislike' => 'Feljegyeztem, kerülni fogom: {list}.', 'remember_what' => 'Mit jegyezzek meg? Például "szeretem a kéket".',
                'memory_list' => 'Ezt tudom{name}. Szereted: {likes}.', 'memory_dislikes' => ' Nem szereted: {list}.', 'memory_empty' => 'Még nem ismerem az ízlésed. Tartsd meg, ami tetszik, a többit vond vissza, vagy mondd: "szeretem a kéket".',
                'forgot' => 'Kész, mindent elfelejtettem az ízlésedről.', 'taste' => 'Az ízlésed szerint:', 'taste_new' => 'Még nem ismerem az ízlésed, itt egy ötlet:', 'fav_color' => 'a kedvenc színed {hex}', 'and_more' => 'és még',
                'colors' => ['red' => 'piros', 'orange' => 'narancs', 'yellow' => 'sárga', 'gold' => 'arany', 'green' => 'zöld', 'blue' => 'kék', 'purple' => 'lila', 'pink' => 'rózsaszín', 'brown' => 'barna', 'white' => 'fehér', 'black' => 'fekete', 'gray' => 'szürke', 'silver' => 'ezüst', 'turquoise' => 'türkiz', 'cyan' => 'cián'],
                'color_word' => '{name} szín',
            ],
            'ru' => [
                'hello_short' => ['Привет!', 'Хей!'], 'suggest_taste' => ['Сделай на мой вкус'], 'examples' => ['Тёмная тема с красным и скруглёнными углами', 'Стеклянные карточки', 'Выключи регистрацию', 'Тень под карточками'],
                'greet' => ['Привет{name}! Я Nexora AI, дизайнер, встроенный в твою тему. Что поменяем сегодня?', 'Здравствуй{name}! Скажи, как должна выглядеть панель или что включить или выключить.'],
                'howareyou' => ['Отлично, спасибо{name}! Панель готова к новому виду. Что задумал?'],
                'doing' => ['Жду твою следующую идею{name}. Я могу переделать панель, изменить любую настройку, добавить CSS-эффекты и запомнить, что тебе нравится.'],
                'who' => ['Я Nexora AI, дизайн-ассистент, встроенный в тему Nexora. Я работаю на твоём сервере: без API-ключа, ничего не уходит наружу. Меняю цвета, стили, любые настройки и Custom CSS и запоминаю, что тебе нравится.'],
                'thanks' => ['Пожалуйста{name}! Что-нибудь ещё?'], 'bye' => ['Пока{name}! Нажми Save, чтобы сохранить изменения.'], 'compliment' => ['Спасибо{name}! Запомню, что тебе это нравится.'],
                'insult' => ['Извини, пока не то. Скажи, что изменить, например «темнее», «меньше свечения» или «синий вместо красного».'],
                'joke' => ['Почему дизайнер расстался с цветовым кругом? Слишком много смешанных сигналов.'], 'love' => ['Как мило{name}! Ты мне тоже нравишься, а твоя панель ещё больше, когда сохранена.'], 'ok' => ['Отлично{name}! Что меняем дальше?'],
                'canyou' => ['Я умею: строить целую палитру из одного цвета («тёмная тема с красным»), менять стиль (стекло, минимализм, игровой, скруглённый), использовать стили и игры (Minecraft, GTA), менять ЛЮБУЮ настройку («выключи регистрацию», «скрой переключатель языка»), добавлять CSS-эффекты («тень под карточками», «анимированный фон») или твой CSS и запоминать, что тебе нравится («мне нравится синий»). Работают и «отменить», «сброс» и «удиви меня».'],
                'unknown' => ['Я не понял. Попробуй «тёмная тема с красным», «стеклянные карточки», «выключи регистрацию» или «что ты умеешь?».'],
                'ask_which' => 'Что именно: {list}?', 'ask_option' => '«{label}» может быть: {list}. Какой?', 'ask_text' => 'Что должно быть в «{label}»? Напиши текст в кавычках, например "Добро пожаловать!".',
                'ask_number' => 'Какое значение для «{label}»? От {min} до {max}.', 'ask_color' => 'Какой цвет для «{label}»? Например «красный» или «#ff3366».',
                'set_on' => '«{label}» включено', 'set_off' => '«{label}» выключено', 'set_value' => '«{label}» → {value}', 'css_added' => 'CSS-эффект: {name}', 'css_removed' => 'CSS-эффект убран: {name}',
                'css_cleared' => 'весь CSS от Nexora AI убран (твой Custom CSS остался)', 'css_pasted' => 'твой CSS добавлен в Custom CSS', 'name_saved' => ['Приятно познакомиться, {name}! Запомню твоё имя.'],
                'remembered' => 'Понял, запомню, что тебе нравится: {list}.', 'remembered_dislike' => 'Записал, буду избегать: {list}.', 'remember_what' => 'Что запомнить? Например «мне нравится синий».',
                'memory_list' => 'Вот что я знаю{name}. Тебе нравится: {likes}.', 'memory_dislikes' => ' Не нравится: {list}.', 'memory_empty' => 'Я пока не знаю твой вкус. Оставляй то, что нравится, отменяй остальное или скажи «мне нравится синий».',
                'forgot' => 'Готово, я забыл всё о твоём вкусе.', 'taste' => 'Сделано на твой вкус:', 'taste_new' => 'Я пока не знаю твой вкус, вот идея:', 'fav_color' => 'твой любимый цвет {hex}', 'and_more' => 'и ещё',
                'colors' => ['red' => 'красный', 'orange' => 'оранжевый', 'yellow' => 'жёлтый', 'gold' => 'золотой', 'green' => 'зелёный', 'blue' => 'синий', 'sky' => 'голубой', 'purple' => 'фиолетовый', 'pink' => 'розовый', 'brown' => 'коричневый', 'white' => 'белый', 'black' => 'чёрный', 'gray' => 'серый', 'silver' => 'серебряный', 'turquoise' => 'бирюзовый', 'cyan' => 'циан'],
                'color_word' => 'цвет {name}',
            ],
        ];
    }
}
