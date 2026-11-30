<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 * Modifying, removing or bypassing the license system or these notices violates the license.
 * nx-wm: nexora/billing-profile
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Billing details of a customer: country, street, city, postal code, region and (optionally) company and VAT ID.
 *
 * Asked on the sign up form and in Billing → Account → Billing details, printed on invoices and, when the admin
 * wants it, required before the first order. Kept in nexora_user_prefs ("country" + "billing_address") so nothing
 * of the panel's own users table changes.
 *
 * Theme Editor switches:
 *   register_address  off | optional | required    sign up form
 *   register_company  0 | 1                         company name and VAT ID fields
 *   bm_require_address 0 | 1                        an order needs complete billing details
 */
final class BillingProfile
{
    public const string KEY = 'billing_address';

    /** Field => max length. Order = order on the form and the invoice. */
    public const array FIELDS = ['company' => 100, 'vat' => 32, 'line1' => 120, 'line2' => 120, 'city' => 80, 'postal' => 16, 'region' => 80];

    /** What the sign up form asks: off | optional | required. */
    public static function mode(NexoraSettings $s): string
    {
        $m = (string) $s->get('register_address', 'off');

        return in_array($m, ['off', 'optional', 'required'], true) ? $m : 'off';
    }

    public static function companyFields(NexoraSettings $s): bool
    {
        return $s->get('register_company', '0') === '1';
    }

    /** True when an order needs complete billing details first. */
    public static function requiredForOrders(NexoraSettings $s): bool
    {
        return $s->get('bm_require_address', '0') === '1';
    }

    /**
     * Validation rules. $required: street, city and postal code must be filled.
     *
     * @return array<string, list<string>>
     */
    public static function rules(bool $required): array
    {
        $text = 'regex:/^[^<>{}\x00-\x1F]*$/u';
        $need = $required ? 'required' : 'nullable';

        return [
            'company' => ['nullable', 'string', 'max:100', $text],
            'vat' => ['nullable', 'string', 'max:32', 'regex:/^[A-Za-z0-9 .\-]*$/'],
            'line1' => [$need, 'string', 'max:120', $text],
            'line2' => ['nullable', 'string', 'max:120', $text],
            'city' => [$need, 'string', 'max:80', $text],
            'postal' => [$need, 'string', 'max:16', 'regex:/^[A-Za-z0-9 \-]*$/'],
            'region' => ['nullable', 'string', 'max:80', $text],
        ];
    }

    /** @return array<string, string> */
    public static function messages(): array
    {
        return [
            'line1.required' => 'Please enter your street and house number.',
            'city.required' => 'Please enter your city.',
            'postal.required' => 'Please enter your postal code.',
            'postal.regex' => 'The postal code may only contain letters, digits, spaces and dashes.',
            'vat.regex' => 'The VAT ID may only contain letters, digits, spaces, dots and dashes.',
            '*.regex' => 'This field contains characters that are not allowed.',
        ];
    }

    /** Trims, squeezes spaces and cuts every field to its length. @return array<string, string> */
    public static function clean(array $in): array
    {
        $out = [];
        foreach (self::FIELDS as $key => $max) {
            $v = is_scalar($in[$key] ?? null) ? (string) $in[$key] : '';
            $v = trim((string) preg_replace('/\s+/u', ' ', strip_tags($v)));
            if ($key === 'vat' || $key === 'postal') {
                $v = strtoupper($v);
            }
            $out[$key] = mb_substr($v, 0, $max);
        }

        return $out;
    }

    /** True when street, city and postal code are filled. */
    public static function complete(array $a, string $country): bool
    {
        return $country !== '' && ($a['line1'] ?? '') !== '' && ($a['city'] ?? '') !== '' && ($a['postal'] ?? '') !== '';
    }

    /** @return array{country: string, address: array<string, string>} */
    public static function get(int $userId): array
    {
        $address = self::clean([]);
        $country = '';
        try {
            $rows = DB::table('nexora_user_prefs')->where('user_id', $userId)->whereIn('key', ['country', self::KEY])->pluck('value', 'key');
            $c = json_decode((string) ($rows['country'] ?? '""'), true);
            $country = is_string($c) && Countries::valid(strtolower($c)) ? strtolower($c) : '';
            $a = json_decode((string) ($rows[self::KEY] ?? '{}'), true);
            if (is_array($a)) {
                $address = self::clean($a);
            }
        } catch (Throwable) {
            // Older install without the prefs table: empty details.
        }

        return ['country' => $country, 'address' => $address];
    }

    public static function save(int $userId, string $country, array $address): void
    {
        $country = strtolower(trim($country));
        if ($country !== '' && ! Countries::valid($country)) {
            throw ValidationException::withMessages(['country' => 'Please select your country.']);
        }
        $rows = [self::KEY => self::clean($address)];
        if ($country !== '') {
            $rows['country'] = $country;
        }
        foreach ($rows as $key => $value) {
            DB::table('nexora_user_prefs')->updateOrInsert(
                ['user_id' => $userId, 'key' => $key],
                ['value' => json_encode($value, JSON_UNESCAPED_UNICODE), 'updated_at' => now(), 'created_at' => now()]
            );
        }
    }

    /**
     * The address as printable lines (company, VAT, street, postal + city, region, country), empty lines left out.
     *
     * @return list<string>
     */
    public static function lines(int $userId): array
    {
        $p = self::get($userId);
        $a = $p['address'];
        $city = trim($a['postal'] . ' ' . $a['city']);
        $lines = [
            $a['company'],
            $a['vat'] !== '' ? 'VAT ID: ' . $a['vat'] : '',
            $a['line1'],
            $a['line2'],
            $city,
            $a['region'],
            $p['country'] !== '' ? Countries::name($p['country']) : '',
        ];

        return array_values(array_filter($lines, static fn (string $l): bool => $l !== ''));
    }
}
