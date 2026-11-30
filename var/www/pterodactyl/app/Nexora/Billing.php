<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:852faba115
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Billing addon: reads the service behind a Pterodactyl server from an external billing
 * system. Billing modules store their service id in the server's "external_id":
 *   Paymenter  external_id = service id
 *   WHMCS      external_id = service id
 *   Blesta     external_id = "<client id>-<service id>"
 *   Custom     any JSON endpoint returning the format documented in the README
 *
 * Everything is normalised to one array (see empty()). Only read calls are made.
 */
final class Billing
{
    public const array PROVIDERS = ['paymenter', 'whmcs', 'blesta', 'custom'];

    public function __construct(private string $provider, private string $url, private string $identifier, private string $secret, private string $template = '')
    {
        $this->url = rtrim(trim($url), '/');
        if (! in_array($provider, self::PROVIDERS, true)) {
            throw new RuntimeException('Unknown billing system.');
        }
        if ($provider !== 'custom' && ! preg_match('#^https?://#i', $this->url)) {
            throw new RuntimeException('The billing URL is not set.');
        }
    }

    /** The service id inside an external_id, '' when it does not look like one. */
    public function serviceId(string $externalId): string
    {
        $externalId = trim($externalId);
        if ($this->provider === 'custom') {
            return $externalId;
        }
        if ($this->provider === 'blesta') {
            return preg_match('/^\d+-(\d+)$/', $externalId, $m) ? $m[1] : (ctype_digit($externalId) ? $externalId : '');
        }

        return ctype_digit($externalId) ? $externalId : '';
    }

    /**
     * @param  array{uuid: string, short: string, id: int, email: string}  $server
     * @return array<string, mixed>
     */
    public function lookup(string $serviceId, array $server): array
    {
        return match ($this->provider) {
            'paymenter' => $this->paymenter($serviceId),
            'whmcs' => $this->whmcs($serviceId),
            'blesta' => $this->blesta($serviceId),
            'custom' => $this->custom($serviceId, $server),
        };
    }

    /** @return array<string, mixed> */
    public static function empty(): array
    {
        return [
            'provider' => '',
            'service_id' => '',
            'plan' => '',
            'group' => '',
            'status' => '',
            'price' => null,
            'currency' => '',
            'cycle' => '',
            'next_due' => '',
            'created' => '',
            'email' => '',
            'manage_url' => '',
            'upgrade_url' => '',
            'pay_url' => '',
            'invoices' => [],
            'unpaid' => 0,
        ];
    }

    // ---------------------------------------------------------------- Paymenter

    /** @return array<string, mixed> */
    private function paymenter(string $id): array
    {
        $res = $this->http()->withToken($this->secret)->acceptJson()
            ->get($this->url . '/api/v1/admin/services/' . rawurlencode($id), ['include' => 'product,invoices,user']);
        $json = $this->json($res, 'Paymenter');
        $service = $json['data'] ?? null;
        if (! is_array($service)) {
            throw new RuntimeException('Paymenter did not return the service.');
        }
        $a = (array) ($service['attributes'] ?? []);
        $included = is_array($json['included'] ?? null) ? $json['included'] : [];
        $find = fn (string $type): array => array_values(array_filter($included, fn ($i): bool => is_array($i) && str_contains(strtolower((string) ($i['type'] ?? '')), $type)));

        $product = $find('product')[0]['attributes'] ?? [];
        $user = $find('user')[0]['attributes'] ?? [];
        $invoices = [];
        foreach ($find('invoice') as $inv) {
            $ia = (array) ($inv['attributes'] ?? []);
            $invoices[] = [
                'id' => (string) ($inv['id'] ?? ''),
                'number' => (string) ($ia['number'] ?? $inv['id'] ?? ''),
                'status' => $this->status((string) ($ia['status'] ?? '')),
                'total' => isset($ia['total']) ? (float) $ia['total'] : null,
                'currency' => (string) ($ia['currency_code'] ?? $a['currency_code'] ?? ''),
                'due' => (string) ($ia['due_at'] ?? ''),
                'url' => $this->url . '/invoices/' . rawurlencode((string) ($inv['id'] ?? '')),
            ];
        }

        return $this->finish([
            'provider' => 'paymenter',
            'service_id' => (string) ($service['id'] ?? $id),
            'plan' => (string) ($a['label'] ?? $product['name'] ?? ''),
            'group' => (string) ($product['name'] ?? ''),
            'status' => $this->status((string) ($a['status'] ?? '')),
            'price' => isset($a['price']) ? (float) $a['price'] : null,
            'currency' => (string) ($a['currency_code'] ?? ''),
            'next_due' => (string) ($a['expires_at'] ?? ''),
            'created' => (string) ($a['created_at'] ?? ''),
            'email' => (string) ($user['email'] ?? ''),
            'manage_url' => $this->url . '/services/' . rawurlencode($id),
            'upgrade_url' => $this->url . '/services/' . rawurlencode($id) . '/upgrade',
            'invoices' => $invoices,
        ]);
    }

    // -------------------------------------------------------------------- WHMCS

    /** @return array<string, mixed> */
    private function whmcs(string $id): array
    {
        $call = function (string $action, array $params): array {
            $res = $this->http()->asForm()->acceptJson()->post($this->url . '/includes/api.php', $params + [
                'identifier' => $this->identifier,
                'secret' => $this->secret,
                'action' => $action,
                'responsetype' => 'json',
            ]);
            $json = $this->json($res, 'WHMCS');
            if (($json['result'] ?? '') !== 'success') {
                throw new RuntimeException('WHMCS: ' . mb_substr((string) ($json['message'] ?? 'request failed'), 0, 200));
            }

            return $json;
        };

        $products = $call('GetClientsProducts', ['serviceid' => $id]);
        $p = $products['products']['product'][0] ?? null;
        if (! is_array($p)) {
            throw new BillingNotLinked('WHMCS has no service #' . $id . '.');
        }
        $clientId = (string) ($p['clientid'] ?? '');

        $currency = '';
        $email = '';
        if ($clientId !== '') {
            try {
                $client = $call('GetClientsDetails', ['clientid' => $clientId, 'stats' => 'false']);
                $currency = (string) ($client['client']['currency_code'] ?? $client['currency_code'] ?? '');
                $email = (string) ($client['client']['email'] ?? $client['email'] ?? '');
            } catch (RuntimeException) {
                // optional
            }
        }

        $invoices = [];
        if ($clientId !== '') {
            try {
                $list = $call('GetInvoices', ['userid' => $clientId, 'status' => 'Unpaid', 'limitnum' => 5, 'orderby' => 'duedate', 'order' => 'asc']);
                foreach ((array) ($list['invoices']['invoice'] ?? []) as $inv) {
                    if (! is_array($inv)) {
                        continue;
                    }
                    $invoices[] = [
                        'id' => (string) ($inv['id'] ?? ''),
                        'number' => (string) (($inv['invoicenum'] ?? '') !== '' ? $inv['invoicenum'] : ($inv['id'] ?? '')),
                        'status' => $this->status((string) ($inv['status'] ?? 'Unpaid')),
                        'total' => isset($inv['total']) ? (float) $inv['total'] : null,
                        'currency' => (string) ($inv['currencycode'] ?? $currency),
                        'due' => (string) ($inv['duedate'] ?? ''),
                        'url' => $this->url . '/viewinvoice.php?id=' . rawurlencode((string) ($inv['id'] ?? '')),
                    ];
                }
            } catch (RuntimeException) {
                // optional
            }
        }

        $due = (string) ($p['nextduedate'] ?? '');

        return $this->finish([
            'provider' => 'whmcs',
            'service_id' => (string) ($p['id'] ?? $id),
            'plan' => (string) ($p['name'] ?? ''),
            'group' => (string) ($p['groupname'] ?? ''),
            'status' => $this->status((string) ($p['status'] ?? '')),
            'price' => isset($p['recurringamount']) ? (float) $p['recurringamount'] : null,
            'currency' => $currency,
            'cycle' => (string) ($p['billingcycle'] ?? ''),
            'next_due' => $due === '0000-00-00' ? '' : $due,
            'created' => (string) ($p['regdate'] ?? ''),
            'email' => $email,
            'manage_url' => $this->url . '/clientarea.php?action=productdetails&id=' . rawurlencode($id),
            'upgrade_url' => $this->url . '/upgrade.php?type=package&id=' . rawurlencode($id),
            'invoices' => $invoices,
        ]);
    }

    // ------------------------------------------------------------------- Blesta

    /** @return array<string, mixed> */
    private function blesta(string $id): array
    {
        $get = function (string $path, array $query): array {
            $res = $this->http()->withBasicAuth($this->identifier, $this->secret)->acceptJson()
                ->get($this->url . '/api/' . $path . '.json', $query);
            $json = $this->json($res, 'Blesta');

            return is_array($json['response'] ?? null) ? $json['response'] : [];
        };

        $s = $get('services/get', ['service_id' => $id]);
        if (! $s) {
            throw new BillingNotLinked('Blesta has no service #' . $id . '.');
        }
        $pricing = (array) ($s['package_pricing'] ?? []);
        $period = (string) ($pricing['period'] ?? '');
        $term = (int) ($pricing['term'] ?? 0);
        $single = ['day' => 'Daily', 'week' => 'Weekly', 'month' => 'Monthly', 'year' => 'Yearly'];
        $cycle = $period === 'onetime' ? 'One time' : ($term > 0 ? ($term === 1 ? ($single[$period] ?? ucfirst($period)) : $term . ' ' . $period . 's') : '');
        $clientId = (string) ($s['client_id'] ?? '');

        $email = '';
        $invoices = [];
        if ($clientId !== '') {
            try {
                $email = (string) ($get('clients/get', ['client_id' => $clientId])['email'] ?? '');
                $list = $get('invoices/getList', ['client_id' => $clientId, 'status' => 'open']);
                foreach (array_slice(array_values($list), 0, 5) as $inv) {
                    if (! is_array($inv)) {
                        continue;
                    }
                    $invoices[] = [
                        'id' => (string) ($inv['id'] ?? ''),
                        'number' => (string) ($inv['id_code'] ?? $inv['id'] ?? ''),
                        'status' => 'unpaid',
                        'total' => isset($inv['due']) ? (float) $inv['due'] : (isset($inv['total']) ? (float) $inv['total'] : null),
                        'currency' => (string) ($inv['currency'] ?? ''),
                        'due' => (string) ($inv['date_due'] ?? ''),
                        'url' => $this->url . '/client/pay/method/' . rawurlencode((string) ($inv['id'] ?? '')) . '/',
                    ];
                }
            } catch (RuntimeException) {
                // optional
            }
        }

        return $this->finish([
            'provider' => 'blesta',
            'service_id' => (string) ($s['id'] ?? $id),
            'plan' => (string) ($s['package']['name'] ?? $s['name'] ?? ''),
            'group' => (string) ($s['package_group_name'] ?? ''),
            'status' => $this->status((string) ($s['status'] ?? '')),
            'price' => isset($pricing['price']) ? (float) ($s['override_price'] ?? $pricing['price']) : null,
            'currency' => (string) ($s['override_currency'] ?? $pricing['currency'] ?? ''),
            'cycle' => $cycle,
            'next_due' => (string) ($s['date_renews'] ?? ''),
            'created' => (string) ($s['date_added'] ?? ''),
            'email' => $email,
            'manage_url' => $this->url . '/client/services/manage/' . rawurlencode($id) . '/',
            'upgrade_url' => $this->url . '/client/services/manage/' . rawurlencode($id) . '/',
            'invoices' => $invoices,
        ]);
    }

    // ------------------------------------------------------------------- Custom

    /**
     * @param  array{uuid: string, short: string, id: int, email: string}  $server
     * @return array<string, mixed>
     */
    private function custom(string $id, array $server): array
    {
        $template = trim($this->template);
        if (! preg_match('#^https?://#i', $template)) {
            throw new RuntimeException('The custom billing URL is not set.');
        }
        $url = strtr($template, [
            '{external_id}' => rawurlencode($id),
            '{uuid}' => rawurlencode($server['uuid']),
            '{short}' => rawurlencode($server['short']),
            '{server_id}' => (string) $server['id'],
            '{email}' => rawurlencode($server['email']),
        ]);
        $req = $this->http()->acceptJson();
        if ($this->secret !== '') {
            $req = $req->withToken($this->secret);
        }
        $res = $req->get($url);
        if ($res->status() === 404) {
            throw new BillingNotLinked('The billing system does not know this server.');
        }
        $j = $this->json($res, 'The billing system');
        $j = is_array($j['data'] ?? null) && ! isset($j['plan']) ? $j['data'] : $j;

        $invoices = [];
        foreach (array_slice((array) ($j['invoices'] ?? []), 0, 5) as $inv) {
            if (is_array($inv)) {
                $invoices[] = [
                    'id' => (string) ($inv['id'] ?? ''),
                    'number' => (string) ($inv['number'] ?? $inv['id'] ?? ''),
                    'status' => $this->status((string) ($inv['status'] ?? 'unpaid')),
                    'total' => isset($inv['total']) ? (float) $inv['total'] : null,
                    'currency' => (string) ($inv['currency'] ?? $j['currency'] ?? ''),
                    'due' => (string) ($inv['due'] ?? ''),
                    'url' => $this->safeUrl((string) ($inv['url'] ?? '')),
                ];
            }
        }

        return $this->finish([
            'provider' => 'custom',
            'service_id' => (string) ($j['service_id'] ?? $id),
            'plan' => (string) ($j['plan'] ?? ''),
            'group' => (string) ($j['group'] ?? ''),
            'status' => $this->status((string) ($j['status'] ?? '')),
            'price' => isset($j['price']) && is_numeric($j['price']) ? (float) $j['price'] : null,
            'currency' => (string) ($j['currency'] ?? ''),
            'cycle' => (string) ($j['cycle'] ?? ''),
            'next_due' => (string) ($j['next_due'] ?? ''),
            'created' => (string) ($j['created'] ?? ''),
            'email' => (string) ($j['email'] ?? ''),
            'manage_url' => $this->safeUrl((string) ($j['manage_url'] ?? '')),
            'upgrade_url' => $this->safeUrl((string) ($j['upgrade_url'] ?? '')),
            'pay_url' => $this->safeUrl((string) ($j['pay_url'] ?? '')),
            'invoices' => $invoices,
        ]);
    }

    // ------------------------------------------------------------------ helpers

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function finish(array $data): array
    {
        $out = array_merge(self::empty(), $data);
        $out['plan'] = mb_substr(strip_tags((string) $out['plan']), 0, 120);
        $out['group'] = mb_substr(strip_tags((string) $out['group']), 0, 120);
        $out['cycle'] = mb_substr(strip_tags((string) $out['cycle']), 0, 40);
        $out['currency'] = mb_substr(strtoupper(preg_replace('/[^A-Za-z]/', '', (string) $out['currency'])), 0, 3);
        $out['invoices'] = array_values(array_filter($out['invoices'], fn (array $i): bool => in_array($i['status'], ['unpaid', 'overdue', 'pending'], true)));
        $out['unpaid'] = count($out['invoices']);
        if ($out['pay_url'] === '' && $out['invoices'] !== []) {
            $out['pay_url'] = $out['invoices'][0]['url'];
        }

        return $out;
    }

    /** Status words of all systems to: active, pending, suspended, cancelled, terminated, unpaid, paid, overdue. */
    private function status(string $s): string
    {
        $s = strtolower(trim($s));

        return match (true) {
            in_array($s, ['active', 'paid', 'pending', 'suspended', 'cancelled', 'terminated', 'overdue', 'unpaid'], true) => $s,
            in_array($s, ['canceled', 'cancel'], true) => 'cancelled',
            in_array($s, ['fraud', 'completed'], true) => $s === 'fraud' ? 'suspended' : 'terminated',
            in_array($s, ['draft', 'open', 'payment pending', 'collections'], true) => 'unpaid',
            in_array($s, ['in_review', 'in review', 'pending payment'], true) => 'pending',
            default => $s === '' ? '' : mb_substr($s, 0, 20),
        };
    }

    private function safeUrl(string $url): string
    {
        return preg_match('#^https?://[^\s"\'<>]+$#i', $url) ? mb_substr($url, 0, 500) : '';
    }

    private function http(): PendingRequest
    {
        return Http::timeout(8)->connectTimeout(5)->withHeaders(['User-Agent' => 'Nexora-Panel-Billing/1.0']);
    }

    /** @return array<string, mixed> */
    private function json(Response $res, string $who): array
    {
        if ($res->status() === 404) {
            throw new BillingNotLinked($who . ' does not know this service.');
        }
        if (in_array($res->status(), [401, 403], true)) {
            throw new RuntimeException($who . ' refused the API key (HTTP ' . $res->status() . ').');
        }
        if (! $res->successful()) {
            throw new RuntimeException($who . ' answered with HTTP ' . $res->status() . '.');
        }
        $json = $res->json();
        if (! is_array($json)) {
            throw new RuntimeException($who . ' did not answer with JSON. Check the billing URL.');
        }

        return $json;
    }
}
