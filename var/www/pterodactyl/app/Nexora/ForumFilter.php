<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:83c772f308
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * Word filter of the Community Forum: finds swearing, insults and slurs before a post is saved.
 *
 * Every text is normalised first, so the usual tricks do not get through:
 *   - upper case, Cyrillic (Serbian) and accents      "ЈЕБЕМ", "Pička", "Scheiße"
 *   - numbers and symbols used as letters             "sh1t", "f@ck", "$hit", "1d10t"
 *   - letters with spaces / dots between them         "f u c k", "f.u.c.k", "k-u-r-a-c"
 *   - stretched letters                               "fuuuuck", "kuraaac"
 *   - masked letters                                  "f*ck", "f**k", "sh!t"
 *
 * Entries of a list:
 *   word        the whole word only            ("ass" does not hit "class" or "assist")
 *   word*       words starting with it         ("fuck*" hits "fucking", "fucker")
 *   *word*      anywhere inside a word         ("*motherfuck*")
 *   two words   a phrase                       ("fils de pute")
 */
final class ForumFilter
{
    /** Built-in lists: language => [profanity, insults & slurs]. */
    private const LISTS = [
        'en' => [
            'label' => 'English',
            'profanity' => [
                '*fuck*', 'fck', 'fcking', 'fuk', 'fuking', 'fukin', 'phuck*', 'shit*', 'bullshit*', 'cunt*', 'bitch*', 'biatch',
                'bastard*', 'asshole*', 'arsehole*', 'ass', 'asses', 'arse', 'dumbass*', 'jackass*', 'dick', 'dicks', 'dickhead*',
                'cock', 'cocks', 'cocksucker*', 'pussy', 'pussies', 'twat*', 'wanker*', 'wanking', 'tits', 'boobs', 'slut*',
                'whore*', 'goddamn*', 'bollocks', 'porn*', '*motherfuck*', 'mofo', 'stfu', 'gtfo', 'kys', 'kill yourself',
            ],
            'insults' => [
                'idiot*', 'moron*', 'retard*', 'imbecile*', 'cretin*', 'scumbag*', 'nigger*', 'nigga*', 'faggot*', 'fag', 'fags',
                'tranny', 'trannies', 'kike*', 'spic', 'spics', 'ching chong', 'wetback*', 'paki', 'pakis', 'gook*', 'coon', 'coons',
            ],
        ],
        'sr' => [
            'label' => 'Serbian / Croatian / Bosnian',
            'profanity' => [
                'jeb*', '*jebem*', '*jebo*', '*jebi*', 'zajeb*', 'najeb*', 'pojeb*', 'izjeb*', 'odjeb*', 'razjeb*', 'ujeb*',
                'kurac', 'kurca', 'kurcu', 'kurcem', 'kurce', 'kurcina*', 'kurcev*', 'picka', 'picke', 'picki', 'picku', 'pickom',
                'pickin*', 'pickica', 'pizda*', 'pizdi*', 'pizdu', 'pizdo', 'govno', 'govna', 'govnu', 'govnar*', 'sranje*', 'srati',
                'seronja*', 'kurva*', 'kurvo', 'drolja*', 'droljo', 'sisa', 'sise', 'guzica', 'supak*', 'majku ti', 'mamu ti',
                'pas ti mater', 'pas ti materin', 'u picku materinu', 'mrs u picku', 'popusi*', 'pusi ga',
            ],
            'insults' => [
                'debil*', 'kreten*', 'idiot*', 'glupan*', 'glupaco', 'glupace', 'budalo', 'budaletin*', 'majmune', 'stoko',
                'seljacino', 'seljober*', 'peder*', 'retard*', 'kopile', 'kopilad*', 'djubre', 'djubretar*', 'umri', 'crkni',
                'ubij se', 'cigan*', 'siptar*', 'balija*', 'smrdljivce',
            ],
        ],
        'de' => [
            'label' => 'German',
            'profanity' => ['scheiss*', 'fick', 'ficken', 'fickt', 'ficker*', 'fickdich', 'gefickt', 'arsch*', 'fotze*', 'muschi', 'wichser*', 'wichsen', 'hure*', 'nutte*', 'kacke', 'verpiss*', 'leck mich'],
            'insults' => ['idiot*', 'vollidiot*', 'arschloch*', 'hurensohn*', 'missgeburt*', 'spast*', 'trottel*', 'penner*', 'schwuchtel*', 'kanake*'],
        ],
        'es' => [
            'label' => 'Spanish',
            'profanity' => ['puta', 'putas', 'puto', 'putos', 'mierda*', 'joder', 'jodete', 'jodido*', 'polla', 'verga*', 'chingar*', 'chinga*', 'pinche*', 'culero*', 'carajo', 'hijo de puta', 'hijueputa*'],
            'insults' => ['cabron*', 'pendejo*', 'gilipollas', 'imbecil*', 'idiota*', 'estupido*', 'maricon*', 'marica', 'mamon*'],
        ],
        'fr' => [
            'label' => 'French',
            'profanity' => ['merde*', 'putain*', 'pute', 'putes', 'bordel', 'encule*', 'couille*', 'chier', 'nique*', 'ntm', 'fils de pute', 'ta gueule', 'ferme ta gueule'],
            'insults' => ['connard*', 'connasse*', 'salope*', 'salaud*', 'abruti*', 'debile*', 'cretin*', 'pede', 'pedes', 'tapette*', 'batard*', 'bouffon*'],
        ],
        'it' => [
            'label' => 'Italian',
            'profanity' => ['cazzo*', 'cazzi', 'minchia*', 'vaffanculo*', 'fanculo*', 'merda*', 'puttana*', 'figa', 'porca puttana', 'porco dio', 'stronzata*'],
            'insults' => ['stronzo*', 'stronza', 'coglione*', 'idiota*', 'imbecille*', 'cretino*', 'frocio*', 'bastardo*'],
        ],
    ];

    /** Normal words that look like a hit (built-in "allowed words"). */
    private const SAFE = [
        'class', 'classic', 'glass', 'grass', 'pass', 'passed', 'password', 'bass', 'mass', 'assist', 'assistant', 'assume', 'assets', 'asset',
        'assign', 'assess', 'cockpit', 'cocktail', 'cockatoo', 'peacock', 'hancock', 'shitake', 'shiitake', 'scunthorpe', 'dickens',
        'dickinson', 'retardant', 'debilitate', 'debilitating', 'jeb', 'jebediah', 'jebidiah', 'pussycat', 'sisak', 'arsenal', 'arsenic',
    ];

    private const CYRILLIC = [
        'а' => 'a', 'б' => 'b', 'в' => 'v', 'г' => 'g', 'д' => 'd', 'ђ' => 'dj', 'е' => 'e', 'ж' => 'z', 'з' => 'z', 'и' => 'i',
        'ј' => 'j', 'к' => 'k', 'л' => 'l', 'љ' => 'lj', 'м' => 'm', 'н' => 'n', 'њ' => 'nj', 'о' => 'o', 'п' => 'p', 'р' => 'r',
        'с' => 's', 'т' => 't', 'ћ' => 'c', 'у' => 'u', 'ф' => 'f', 'х' => 'h', 'ц' => 'c', 'ч' => 'c', 'џ' => 'dz', 'ш' => 's',
        'й' => 'j', 'ы' => 'y', 'э' => 'e', 'ю' => 'ju', 'я' => 'ja', 'ь' => '', 'ъ' => '', 'ё' => 'e', 'щ' => 'sc',
    ];

    private const ACCENTS = [
        'č' => 'c', 'ć' => 'c', 'š' => 's', 'ž' => 'z', 'đ' => 'dj', 'ß' => 'ss', 'ä' => 'a', 'ö' => 'o', 'ü' => 'u', 'à' => 'a', 'á' => 'a',
        'â' => 'a', 'ã' => 'a', 'å' => 'a', 'æ' => 'ae', 'ç' => 'c', 'è' => 'e', 'é' => 'e', 'ê' => 'e', 'ë' => 'e', 'ì' => 'i', 'í' => 'i',
        'î' => 'i', 'ï' => 'i', 'ñ' => 'n', 'ò' => 'o', 'ó' => 'o', 'ô' => 'o', 'õ' => 'o', 'ø' => 'o', 'ù' => 'u', 'ú' => 'u', 'û' => 'u',
        'ý' => 'y', 'ÿ' => 'y', 'ł' => 'l', 'ń' => 'n', 'ś' => 's', 'ź' => 'z', 'ż' => 'z', 'ę' => 'e', 'ą' => 'a', 'ř' => 'r', 'ě' => 'e',
        'ů' => 'u', 'ť' => 't', 'ď' => 'd', 'ň' => 'n',
    ];

    /** Numbers and symbols used as letters (only inside words that also have letters). */
    private const LEET = ['0' => 'o', '1' => 'i', '3' => 'e', '4' => 'a', '5' => 's', '7' => 't', '8' => 'b', '@' => 'a', '$' => 's', '!' => 'i', '|' => 'i', '€' => 'e'];

    /** @var array<string, array{exact: array<string, string>, prefix: array<string, string>, inner: array<string, string>, phrase: array<string, string>}> */
    private array $compiled = [];

    /** The same lists with every run of a letter squeezed to one ("asshole" -> "ashole"). @var array<string, array<string, string>> */
    private array $squeezed = [];

    /** @var array<string, true> */
    private array $safe = [];

    /**
     * @param list<string> $languages   built-in lists to use (en, sr, de, es, fr, it)
     * @param bool         $insults     also insults and slurs
     * @param list<string> $extra       words of the admin (same syntax)
     * @param list<string> $allowed     words that are never blocked
     */
    public function __construct(array $languages, bool $insults = true, array $extra = [], array $allowed = [])
    {
        $entries = [];
        foreach ($languages as $lang) {
            if (! isset(self::LISTS[$lang])) {
                continue;
            }
            array_push($entries, ...self::LISTS[$lang]['profanity']);
            if ($insults) {
                array_push($entries, ...self::LISTS[$lang]['insults']);
            }
        }
        array_push($entries, ...$extra);
        $this->compile($entries);

        foreach (self::SAFE as $w) {
            $this->safe[$w] = true;
        }
        foreach ($allowed as $w) {
            $n = $this->normalizeWord((string) $w);
            if ($n !== '') {
                $this->safe[$n] = true;
            }
        }
    }

    /** @return array<string, array{label: string, profanity: int, insults: int}> */
    public static function languages(): array
    {
        $out = [];
        foreach (self::LISTS as $code => $l) {
            $out[$code] = ['label' => $l['label'], 'profanity' => count($l['profanity']), 'insults' => count($l['insults'])];
        }

        return $out;
    }

    /** One entry per line (or comma separated); trims, drops empty lines, at most 2000 entries. @return list<string> */
    public static function parseList(string $raw): array
    {
        $parts = preg_split('/[\r\n,]+/u', $raw) ?: [];
        $out = [];
        foreach ($parts as $p) {
            $p = trim(mb_strtolower($p));
            if ($p !== '' && mb_strlen($p) <= 60) {
                $out[$p] = true;
            }
        }

        return array_slice(array_keys($out), 0, 2000);
    }

    private function compile(array $entries): void
    {
        $this->compiled = ['exact' => [], 'prefix' => [], 'inner' => [], 'phrase' => []];
        foreach ($entries as $raw) {
            $raw = trim(mb_strtolower((string) $raw));
            if ($raw === '') {
                continue;
            }
            $inner = str_starts_with($raw, '*') && str_ends_with($raw, '*') && mb_strlen($raw) > 2;
            $prefix = ! $inner && str_ends_with($raw, '*');
            $word = trim($raw, '*');
            if (str_contains($word, ' ')) {
                $phrase = implode(' ', array_map(fn ($w) => $this->normalizeWord($w), preg_split('/\s+/u', $word) ?: []));
                if (trim($phrase) !== '') {
                    $this->compiled['phrase'][$phrase] = $word;
                }
                continue;
            }
            $n = $this->normalizeWord($word);
            if ($n === '') {
                continue;
            }
            $bucket = $inner ? 'inner' : ($prefix ? 'prefix' : 'exact');
            $this->compiled[$bucket][$n] = $word;
        }
        $this->squeezed = ['exact' => [], 'prefix' => [], 'inner' => []];
        foreach (['exact', 'prefix', 'inner'] as $bucket) {
            foreach ($this->compiled[$bucket] as $n => $word) {
                $sq = self::squeeze($n);
                // Short words squeezed ("ass" -> "as") would hit normal words, they are only compared as written.
                // Whole words with a double letter ("coons", "boobs") squeezed would hit normal words ("cons", "bobs").
                if (strlen($sq) >= 4 && ($bucket !== 'exact' || $sq === $n)) {
                    $this->squeezed[$bucket][$sq] = $word;
                }
            }
        }
    }

    /** Lower case, Cyrillic -> Latin, no accents. */
    private function fold(string $text): string
    {
        $text = mb_strtolower($text);

        return strtr(strtr($text, self::CYRILLIC), self::ACCENTS);
    }

    /** One word for comparing: folded, leet -> letters, only a-z left. */
    private function normalizeWord(string $word): string
    {
        $word = $this->fold($word);
        if (preg_match('/[a-z]/', $word)) {
            $word = strtr($word, self::LEET);
        }

        return (string) preg_replace('/[^a-z]/', '', $word);
    }

    /** "fuuuuck" -> "fuck", "kurrrac" -> "kurac" (every run of the same letter becomes one). */
    private static function squeeze(string $word): string
    {
        return (string) preg_replace('/(.)\1+/', '$1', $word);
    }

    /**
     * Tokens of a text with their position in the original: [original, normalised, offset].
     *
     * @return list<array{0: string, 1: string, 2: int}>
     */
    private function tokens(string $text): array
    {
        preg_match_all('/[\p{L}\p{N}@$!|*€#]+/u', $text, $m, PREG_OFFSET_CAPTURE);
        $out = [];
        foreach ($m[0] as [$raw, $offset]) {
            $trimmed = trim($raw, '*!#|');
            if ($trimmed === '') {
                continue;
            }
            $out[] = [$trimmed, $this->normalizeWord(str_replace(['*', '#'], '', $trimmed)), (int) $offset + strpos($raw, $trimmed)];
        }

        return $out;
    }

    /** The entry a normalised word hits, or null. $masked: the word as typed with * or # in it ("f*ck"). */
    private function hit(string $word, string $masked = ''): ?string
    {
        if ($word === '' || isset($this->safe[$word])) {
            return null;
        }
        $squeezed = self::squeeze($word);
        if (isset($this->safe[$squeezed])) {
            return null;
        }
        foreach ([[$word, $this->compiled], [$squeezed, $this->squeezed]] as [$w, $lists]) {
            if (isset($lists['exact'][$w])) {
                return $lists['exact'][$w];
            }
            foreach ($lists['prefix'] as $p => $label) {
                if (str_starts_with($w, (string) $p)) {
                    return $label;
                }
            }
            foreach ($lists['inner'] as $p => $label) {
                if (str_contains($w, (string) $p)) {
                    return $label;
                }
            }
        }
        // Masked letters: "f*ck", "f**k", "sh#t".
        if ($masked !== '' && preg_match('/[*#]/', $masked)) {
            $folded = $this->fold($masked);
            $letters = preg_replace('/[^a-z*#]/', '', strtr($folded, self::LEET)) ?? '';
            $known = substr_count($letters, '*') + substr_count($letters, '#');
            if (strlen($letters) >= 3 && $known < strlen($letters) - 1) {
                $pattern = '/^' . str_replace(['\*', '\#'], '[a-z]', preg_quote($letters, '/')) . '$/';
                foreach (['exact', 'prefix', 'inner'] as $bucket) {
                    foreach ($this->compiled[$bucket] as $w => $label) {
                        if (strlen($w) >= 4 && preg_match($pattern, $w)) {
                            return $label;
                        }
                    }
                }
            }
        }

        return null;
    }

    /**
     * Every blocked word of a text (as the list writes it), empty when the text is clean.
     *
     * @return list<string>
     */
    public function check(string $text): array
    {
        $hits = [];
        $tokens = $this->tokens($text);
        foreach ($tokens as [$raw, $norm]) {
            $h = $this->hit($norm, $raw);
            if ($h !== null) {
                $hits[$h] = true;
            }
        }

        // Letters with spaces / dots between them: "f u c k", "f.u.c.k", "k u r a c".
        $folded = $this->fold($text);
        if (preg_match_all('/(?<![\p{L}\p{N}])(?:[\p{L}\p{N}@$!][\s.\-_,*+~\/\\\\]{1,3}){2,}[\p{L}\p{N}@$!](?![\p{L}\p{N}])/u', $folded, $m)) {
            foreach ($m[0] as $run) {
                $joined = $this->normalizeWord((string) preg_replace('/[\s.\-_,*+~\/\\\\]/u', '', $run));
                $h = $this->hit($joined);
                if ($h !== null) {
                    $hits[$h] = true;
                }
            }
        }

        // Phrases ("fils de pute", "majku ti") on the normalised words.
        if ($this->compiled['phrase']) {
            $line = ' ' . implode(' ', array_filter(array_map(fn ($t) => $t[1], $tokens), fn ($w) => $w !== '')) . ' ';
            $squeezedLine = ' ' . implode(' ', array_map(fn ($t) => self::squeeze($t[1]), $tokens)) . ' ';
            foreach ($this->compiled['phrase'] as $phrase => $label) {
                if (str_contains($line, ' ' . $phrase . ' ') || str_contains($squeezedLine, ' ' . self::squeeze($phrase) . ' ')) {
                    $hits[$label] = true;
                }
            }
        }

        return array_keys($hits);
    }

    /** The text with every blocked single word replaced by its first letter and stars ("f***"). */
    public function mask(string $text): string
    {
        $tokens = $this->tokens($text);
        for ($i = count($tokens) - 1; $i >= 0; $i--) {
            [$raw, $norm, $offset] = $tokens[$i];
            if ($this->hit($norm, $raw) !== null) {
                $len = mb_strlen($raw);
                $first = mb_substr($raw, 0, 1);
                $text = substr($text, 0, $offset) . $first . str_repeat('*', max(2, $len - 1)) . substr($text, $offset + strlen($raw));
            }
        }

        return $text;
    }

    /** "fuck" -> "f**k" for messages to the user. */
    public static function hide(string $word): string
    {
        $len = mb_strlen($word);
        if ($len <= 2) {
            return mb_substr($word, 0, 1) . '*';
        }
        if (str_contains($word, ' ')) {
            return implode(' ', array_map([self::class, 'hide'], explode(' ', $word)));
        }

        return mb_substr($word, 0, 1) . str_repeat('*', $len - 2) . mb_substr($word, -1);
    }
}
