<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:29b5a5605c
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * Flag of a location. Order: uploaded picture > flag picked by hand > automatic.
 *
 * Automatic = taken from the location's short code, so "FI", "de-fra", "us.east", "GER",
 * "FIN", "UK" and "srb1" all give a flag. When the short code says nothing, the long name
 * ("Frankfurt, Germany") is searched for a country name.
 */
final class LocationFlags
{
    public const string TABLE = 'nexora_location_flags';

    /** Default examples shown in Admin -> Locations. */
    public const array DEFAULTS = ['FI' => 'fi', 'DE' => 'de'];

    /** @var array<string, string> three letter / common abbreviation => ISO 3166-1 alpha-2 */
    private const array ABBR = [
        'fin' => 'fi', 'ger' => 'de', 'deu' => 'de', 'gbr' => 'gb', 'eng' => 'gb', 'usa' => 'us', 'fra' => 'fr', 'nld' => 'nl', 'hol' => 'nl',
        'pol' => 'pl', 'swe' => 'se', 'nor' => 'no', 'dnk' => 'dk', 'den' => 'dk', 'esp' => 'es', 'spa' => 'es', 'ita' => 'it', 'prt' => 'pt',
        'por' => 'pt', 'che' => 'ch', 'sui' => 'ch', 'aut' => 'at', 'bel' => 'be', 'cze' => 'cz', 'svk' => 'sk', 'hun' => 'hu', 'rou' => 'ro',
        'rom' => 'ro', 'bgr' => 'bg', 'bul' => 'bg', 'grc' => 'gr', 'gre' => 'gr', 'tur' => 'tr', 'rus' => 'ru', 'ukr' => 'ua', 'srb' => 'rs',
        'ser' => 'rs', 'hrv' => 'hr', 'cro' => 'hr', 'svn' => 'si', 'slo' => 'si', 'bih' => 'ba', 'mne' => 'me', 'mkd' => 'mk', 'alb' => 'al',
        'lva' => 'lv', 'ltu' => 'lt', 'est' => 'ee', 'isl' => 'is', 'irl' => 'ie', 'lux' => 'lu', 'can' => 'ca', 'mex' => 'mx', 'bra' => 'br',
        'arg' => 'ar', 'chl' => 'cl', 'jpn' => 'jp', 'kor' => 'kr', 'chn' => 'cn', 'hkg' => 'hk', 'sgp' => 'sg', 'ind' => 'in', 'aus' => 'au',
        'nzl' => 'nz', 'zaf' => 'za', 'are' => 'ae', 'uae' => 'ae', 'isr' => 'il', 'sau' => 'sa', 'egy' => 'eg', 'idn' => 'id', 'tha' => 'th',
        'vnm' => 'vn', 'mys' => 'my', 'phl' => 'ph', 'twn' => 'tw', 'cyp' => 'cy', 'mlt' => 'mt', 'mda' => 'md', 'blr' => 'by', 'kaz' => 'kz',
    ];

    /** @var array<string, string> country name (lower case) => alpha-2, for the long name of a location */
    private const array NAMES = [
        'finland' => 'fi', 'germany' => 'de', 'united kingdom' => 'gb', 'great britain' => 'gb', 'england' => 'gb', 'united states' => 'us',
        'usa' => 'us', 'france' => 'fr', 'netherlands' => 'nl', 'holland' => 'nl', 'poland' => 'pl', 'sweden' => 'se', 'norway' => 'no',
        'denmark' => 'dk', 'spain' => 'es', 'italy' => 'it', 'portugal' => 'pt', 'switzerland' => 'ch', 'austria' => 'at', 'belgium' => 'be',
        'czech' => 'cz', 'slovakia' => 'sk', 'hungary' => 'hu', 'romania' => 'ro', 'bulgaria' => 'bg', 'greece' => 'gr', 'turkey' => 'tr',
        'russia' => 'ru', 'ukraine' => 'ua', 'serbia' => 'rs', 'croatia' => 'hr', 'slovenia' => 'si', 'bosnia' => 'ba', 'montenegro' => 'me',
        'macedonia' => 'mk', 'albania' => 'al', 'latvia' => 'lv', 'lithuania' => 'lt', 'estonia' => 'ee', 'iceland' => 'is', 'ireland' => 'ie',
        'luxembourg' => 'lu', 'canada' => 'ca', 'mexico' => 'mx', 'brazil' => 'br', 'argentina' => 'ar', 'chile' => 'cl', 'japan' => 'jp',
        'korea' => 'kr', 'china' => 'cn', 'hong kong' => 'hk', 'singapore' => 'sg', 'india' => 'in', 'australia' => 'au', 'new zealand' => 'nz',
        'south africa' => 'za', 'emirates' => 'ae', 'israel' => 'il', 'saudi' => 'sa', 'egypt' => 'eg', 'indonesia' => 'id', 'thailand' => 'th',
        'vietnam' => 'vn', 'malaysia' => 'my', 'philippines' => 'ph', 'taiwan' => 'tw', 'cyprus' => 'cy', 'malta' => 'mt', 'moldova' => 'md',
        'belarus' => 'by', 'kazakhstan' => 'kz',
    ];

    private static function ready(): bool
    {
        try {
            return Schema::hasTable(self::TABLE);
        } catch (Throwable) {
            return false;
        }
    }

    /** Country code guessed from the short code (and the long name), '' when nothing matches. */
    public static function detect(string $short, string $long = ''): string
    {
        $short = strtolower(trim($short));
        if ($short !== '') {
            // "fi", "de-fra", "us.east", "nl_1": two letters, then nothing or a separator.
            if (preg_match('/^([a-z]{2})(?:$|[^a-z])/', $short, $m)) {
                return $m[1] === 'uk' ? 'gb' : $m[1];
            }
            // "ger", "fin", "srb1", "usa-east": a known abbreviation.
            if (preg_match('/^([a-z]{3})(?:$|[^a-z])/', $short, $m) && isset(self::ABBR[$m[1]])) {
                return self::ABBR[$m[1]];
            }
        }
        $long = strtolower($long);
        if ($long !== '') {
            foreach (self::NAMES as $name => $code) {
                if (preg_match('/(^|[^a-z])' . preg_quote($name, '/') . '([^a-z]|$)/', $long)) {
                    return $code;
                }
            }
        }

        return '';
    }

    /** @return array<int, array{country: string, image: string}> location id => manual choice */
    public static function all(): array
    {
        if (! self::ready()) {
            return [];
        }
        try {
            $out = [];
            foreach (DB::table(self::TABLE)->get(['location_id', 'country', 'image']) as $r) {
                $out[(int) $r->location_id] = ['country' => (string) ($r->country ?? ''), 'image' => (string) ($r->image ?? '')];
            }

            return $out;
        } catch (Throwable) {
            return [];
        }
    }

    /**
     * Everything the browser needs for one flag.
     *
     * @param  array<int, array{country: string, image: string}>|null  $manual  result of all(), pass it when resolving many
     * @return array{country: string, flag: string, auto: string, source: string}
     *         country = code to show, flag = uploaded picture url ('' = none), auto = what the short code gives,
     *         source = "upload" | "manual" | "auto" | "none"
     */
    public static function resolve(int $locationId, string $short, string $long = '', ?array $manual = null): array
    {
        $manual ??= self::all();
        $auto = self::detect($short, $long);
        $m = $manual[$locationId] ?? ['country' => '', 'image' => ''];

        if ($m['image'] !== '') {
            return ['country' => $m['country'] !== '' ? $m['country'] : $auto, 'flag' => $m['image'], 'auto' => $auto, 'source' => 'upload'];
        }
        if ($m['country'] !== '') {
            return ['country' => $m['country'], 'flag' => '', 'auto' => $auto, 'source' => 'manual'];
        }

        return ['country' => $auto, 'flag' => '', 'auto' => $auto, 'source' => $auto !== '' ? 'auto' : 'none'];
    }

    public static function set(int $locationId, ?string $country, ?string $image): void
    {
        if (! self::ready()) {
            throw new \RuntimeException('Run "php artisan migrate".');
        }
        $country = $country !== null && $country !== '' ? strtolower($country) : null;
        $image = $image !== null && $image !== '' ? $image : null;
        if ($country === null && $image === null) {
            DB::table(self::TABLE)->where('location_id', $locationId)->delete();

            return;
        }
        $now = now();
        DB::table(self::TABLE)->updateOrInsert(
            ['location_id' => $locationId],
            ['country' => $country, 'image' => $image, 'updated_at' => $now, 'created_at' => $now]
        );
    }

    /** Two letter codes of the flags that ship with the theme. @return list<string> */
    public static function available(): array
    {
        $out = [];
        foreach (glob(public_path('nexora/flags/*.svg')) ?: [] as $file) {
            $code = basename($file, '.svg');
            if (preg_match('/^[a-z]{2}$/', $code) && $code !== 'xx') {
                $out[] = $code;
            }
        }
        sort($out);

        return $out;
    }

    private const array SVG_TAGS = ['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'defs',
        'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'pattern', 'title', 'desc', 'symbol', 'use', 'text', 'tspan'];

    private const array SVG_ATTRS = ['id', 'class', 'd', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height',
        'points', 'fill', 'fill-opacity', 'fill-rule', 'clip-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap',
        'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'opacity', 'transform', 'viewbox', 'preserveaspectratio',
        'xmlns', 'xmlns:xlink', 'version', 'offset', 'stop-color', 'stop-opacity', 'gradientunits', 'gradienttransform',
        'patternunits', 'patterntransform', 'clip-path', 'mask', 'href', 'xlink:href', 'font-size', 'font-family',
        'font-weight', 'text-anchor', 'style', 'fx', 'fy', 'spreadmethod', 'maskunits', 'clippathunits'];

    /**
     * A flag SVG rebuilt with drawing elements and attributes only (no scripts, events, foreign content,
     * external references). Null when the file is not an SVG.
     */
    public static function cleanSvg(string $raw): ?string
    {
        if ($raw === '' || strlen($raw) > 1048576 || preg_match('/<!(DOCTYPE|ENTITY)/i', $raw)) {
            return null;
        }
        $doc = new \DOMDocument();
        $prev = libxml_use_internal_errors(true);
        // LIBXML_NONET: never load anything from the network; no LIBXML_NOENT, so entities are not expanded.
        $ok = $doc->loadXML($raw, LIBXML_NONET);
        libxml_clear_errors();
        libxml_use_internal_errors($prev);
        $root = $doc->documentElement;
        if (! $ok || $root === null || strtolower($root->localName) !== 'svg') {
            return null;
        }

        $clean = static function (\DOMElement $el) use (&$clean): void {
            foreach (iterator_to_array($el->childNodes) as $child) {
                if ($child instanceof \DOMElement) {
                    if (! in_array(strtolower($child->localName), self::SVG_TAGS, true)) {
                        $el->removeChild($child);
                        continue;
                    }
                    $clean($child);
                } elseif (! ($child instanceof \DOMText)) {
                    // comments, processing instructions, CDATA (could hold CSS / script)
                    $el->removeChild($child);
                }
            }
            foreach (iterator_to_array($el->attributes) as $attr) {
                $name = strtolower($attr->nodeName);
                $value = (string) $attr->nodeValue;
                $bad = ! in_array($name, self::SVG_ATTRS, true)
                    || (in_array($name, ['href', 'xlink:href'], true) && ! str_starts_with(trim($value), '#'))
                    || preg_match('/javascript:|expression\s*\(|url\s*\(\s*[\'"]?\s*(?!#)|@import/i', $value);
                if ($bad) {
                    $el->removeAttributeNode($attr);
                }
            }
        };
        $clean($root);

        $out = $doc->saveXML($root);

        return $out === false ? null : $out;
    }
}
