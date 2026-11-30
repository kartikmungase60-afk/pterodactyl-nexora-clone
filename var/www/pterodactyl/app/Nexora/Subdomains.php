<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:f64e1aa862
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Pterodactyl\Models\Server;
use RuntimeException;
use Throwable;

/**
 * Subdomains addon: users give their server an address like survival.play.example.com.
 * The records live in Cloudflare DNS (an API token with Zone → DNS → Edit):
 *
 *   name.domain                 A / AAAA to the IP of the server's allocation (CNAME when that is a host name)
 *   _minecraft._tcp.name.domain SRV with the port, for Minecraft Java eggs, so players need no port
 *
 * Records are never proxied (game traffic can not go through the Cloudflare proxy).
 */
final class Subdomains
{
    public const string TABLE = 'nexora_subdomains';

    private const string API = 'https://api.cloudflare.com/client/v4';

    /** Names nobody can take, on top of the list in the settings. */
    private const array RESERVED = ['www', 'mail', 'smtp', 'imap', 'pop', 'ftp', 'ns1', 'ns2', 'mx', 'autoconfig', 'autodiscover', '_dmarc', 'localhost'];

    /** Unsaved values from the Theme Editor (Test connection), key => value. */
    private array $override = [];

    public function __construct(private NexoraSettings $settings) {}

    /** A copy that reads these values instead of the saved settings (used by the test button). */
    public function with(array $values): self
    {
        $copy = clone $this;
        foreach ($values as $k => $v) {
            if (is_string($v) && $v !== '' && $v !== '********') {
                $copy->override[$k] = $v;
            }
        }

        return $copy;
    }

    private function setting(string $key, string $default = ''): string
    {
        return $this->override[$key] ?? $this->settings->get($key, $default);
    }

    public static function make(): self
    {
        return new self(app(NexoraSettings::class));
    }

    public function enabled(): bool
    {
        return $this->settings->bool('subdomains_enabled') && $this->token() !== '' && $this->domains() !== [];
    }

    /** Addon on and the server's egg is allowed (no eggs picked = every server). */
    public function enabledFor(int $eggId): bool
    {
        if (! $this->enabled()) {
            return false;
        }
        $eggs = $this->eggList('subdomains_eggs');

        return $eggs === [] || in_array($eggId, $eggs, true);
    }

    /** Minecraft Java eggs: an SRV record is added, so the address works without a port. */
    public function srvFor(int $eggId): bool
    {
        return $this->settings->get('subdomains_srv', '1') === '1' && in_array($eggId, $this->eggList('subdomains_srv_eggs'), true);
    }

    public function limit(): int
    {
        return max(1, min(20, (int) $this->settings->get('subdomains_limit', '1')));
    }

    /** @return list<string> the domains users can pick, e.g. play.example.com */
    public function domains(): array
    {
        $out = [];
        foreach (preg_split('/[\s,]+/', strtolower($this->setting('subdomains_domains'))) ?: [] as $d) {
            $d = trim($d, ". \t");
            if ($d !== '' && preg_match('/^(?=.{3,190}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/', $d) && ! in_array($d, $out, true)) {
                $out[] = $d;
            }
        }

        return array_slice($out, 0, 20);
    }

    /** null when the name is fine, otherwise the reason. */
    public function invalidName(string $name): ?string
    {
        if (! preg_match('/^[a-z0-9]([a-z0-9-]{0,30}[a-z0-9])?$/', $name)) {
            return 'Use 1 to 32 characters: lowercase letters, numbers and dashes (not at the start or end).';
        }
        $min = max(1, min(32, (int) $this->settings->get('subdomains_min', '3')));
        if (strlen($name) < $min) {
            return "The name needs at least {$min} characters.";
        }
        $blocked = array_filter(array_map('trim', preg_split('/[\s,]+/', strtolower($this->settings->get('subdomains_blocked'))) ?: []));
        if (in_array($name, self::RESERVED, true) || in_array($name, $blocked, true)) {
            return 'This name is reserved. Please pick another one.';
        }

        return null;
    }

    /* ------------------------------------------------------------------ records */

    /**
     * Where the name points: [type, content, port].
     *
     * @return array{0: string, 1: string, 2: int}
     */
    public function target(Server $server): array
    {
        $allocation = $server->allocation;
        if ($allocation === null) {
            throw new RuntimeException('This server has no address yet.');
        }
        $port = (int) $allocation->port;
        foreach ([(string) ($allocation->ip_alias ?? ''), (string) $allocation->ip, (string) ($server->node?->fqdn ?? '')] as $host) {
            $host = trim($host);
            if ($host === '') {
                continue;
            }
            if (filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 | FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
                return ['A', $host, $port];
            }
            if (filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6 | FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
                return ['AAAA', $host, $port];
            }
            if (! filter_var($host, FILTER_VALIDATE_IP) && preg_match('/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i', $host)) {
                return ['CNAME', strtolower($host), $port];
            }
        }

        throw new RuntimeException('This server has no public address the subdomain could point to. Ask an administrator to set an IP alias on the allocation.');
    }

    /** Creates the records in Cloudflare and saves the row. */
    public function create(Server $server, string $name, string $domain): object
    {
        if (! in_array($domain, $this->domains(), true)) {
            throw new RuntimeException('This domain is not available.');
        }
        if (($why = $this->invalidName($name)) !== null) {
            throw new RuntimeException($why);
        }
        if (DB::table(self::TABLE)->where('name', $name)->where('domain', $domain)->exists()) {
            throw new RuntimeException("{$name}.{$domain} is already taken.");
        }
        if (DB::table(self::TABLE)->where('server_id', $server->id)->count() >= $this->limit()) {
            throw new RuntimeException('This server already has the most subdomains it can have.');
        }

        $fqdn = "{$name}.{$domain}";
        $zone = $this->zoneFor($domain);
        [$type, $content, $port] = $this->target($server);
        if ($this->existing($zone, $fqdn) !== []) {
            throw new RuntimeException("{$fqdn} is already in use.");
        }

        $records = ['main' => $this->createRecord($zone, ['type' => $type, 'name' => $fqdn, 'content' => $content, 'ttl' => 1, 'proxied' => false, 'comment' => $this->comment($server)])];
        try {
            if ($this->srvFor((int) $server->egg_id)) {
                $records['srv'] = $this->createRecord($zone, [
                    'type' => 'SRV',
                    'name' => "_minecraft._tcp.{$fqdn}",
                    'ttl' => 1,
                    'data' => ['priority' => 0, 'weight' => 5, 'port' => $port, 'target' => $fqdn],
                    'comment' => $this->comment($server),
                ]);
            }
        } catch (Throwable $e) {
            $this->deleteRecord($zone, $records['main']);
            throw $e;
        }

        $id = DB::table(self::TABLE)->insertGetId([
            'server_id' => $server->id,
            'name' => $name,
            'domain' => $domain,
            'zone_id' => $zone,
            'target' => "{$type} {$content}",
            'port' => $port,
            'records' => json_encode($records),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return DB::table(self::TABLE)->find($id);
    }

    /** Points the records to the server's current address again (after a new allocation). */
    public function sync(object $row, Server $server): object
    {
        [$type, $content, $port] = $this->target($server);
        $records = json_decode((string) $row->records, true) ?: [];
        $fqdn = "{$row->name}.{$row->domain}";
        $main = ['type' => $type, 'name' => $fqdn, 'content' => $content, 'ttl' => 1, 'proxied' => false, 'comment' => $this->comment($server)];
        if (! empty($records['main'])) {
            try {
                $this->cf()->put(self::API . "/zones/{$row->zone_id}/dns_records/{$records['main']}", $main)->throw();
            } catch (Throwable) {
                $records['main'] = $this->createRecord((string) $row->zone_id, $main);
            }
        } else {
            $records['main'] = $this->createRecord((string) $row->zone_id, $main);
        }
        if ($this->srvFor((int) $server->egg_id)) {
            $srv = ['type' => 'SRV', 'name' => "_minecraft._tcp.{$fqdn}", 'ttl' => 1, 'data' => ['priority' => 0, 'weight' => 5, 'port' => $port, 'target' => $fqdn], 'comment' => $this->comment($server)];
            if (! empty($records['srv'])) {
                try {
                    $this->cf()->put(self::API . "/zones/{$row->zone_id}/dns_records/{$records['srv']}", $srv)->throw();
                } catch (Throwable) {
                    $records['srv'] = $this->createRecord((string) $row->zone_id, $srv);
                }
            } else {
                $records['srv'] = $this->createRecord((string) $row->zone_id, $srv);
            }
        } elseif (! empty($records['srv'])) {
            $this->deleteRecord((string) $row->zone_id, (string) $records['srv']);
            unset($records['srv']);
        }
        DB::table(self::TABLE)->where('id', $row->id)->update([
            'target' => "{$type} {$content}", 'port' => $port, 'records' => json_encode($records), 'updated_at' => now(),
        ]);

        return DB::table(self::TABLE)->find($row->id);
    }

    public function delete(object $row): void
    {
        foreach (json_decode((string) $row->records, true) ?: [] as $id) {
            if (is_string($id) && $id !== '') {
                $this->deleteRecord((string) $row->zone_id, $id);
            }
        }
        DB::table(self::TABLE)->where('id', $row->id)->delete();
    }

    /** The address players type: name.domain (Minecraft with SRV) or name.domain:port. */
    public function format(object $row): array
    {
        $records = json_decode((string) $row->records, true) ?: [];
        $host = "{$row->name}.{$row->domain}";
        $srv = ! empty($records['srv']);

        return [
            'id' => (int) $row->id,
            'name' => (string) $row->name,
            'domain' => (string) $row->domain,
            'host' => $host,
            'address' => $srv || ! $row->port ? $host : "{$host}:{$row->port}",
            'srv' => $srv,
            'target' => (string) $row->target,
            'port' => (int) $row->port,
            'created_at' => (string) $row->created_at,
        ];
    }

    /** Test from Theme Editor → Addons: the token works and every domain has a zone. */
    public function test(): array
    {
        if ($this->token() === '') {
            return ['ok' => false, 'message' => 'Enter the Cloudflare API token first.'];
        }
        $found = [];
        foreach ($this->domains() as $d) {
            try {
                $this->zoneFor($d, true);
                $found[] = $d;
            } catch (Throwable $e) {
                return ['ok' => false, 'message' => $d . ': ' . $e->getMessage()];
            }
        }

        return $found === []
            ? ['ok' => false, 'message' => 'Add at least one domain.']
            : ['ok' => true, 'message' => 'Connected. Zones found for ' . implode(', ', $found) . '.'];
    }

    /** Hourly: records of servers that were deleted are removed from Cloudflare. */
    public static function tick(): void
    {
        try {
            $self = self::make();
            if ($self->token() === '') {
                return;
            }
            $gone = DB::table(self::TABLE)->whereNotIn('server_id', DB::table('servers')->select('id'))->limit(50)->get();
            foreach ($gone as $row) {
                try {
                    $self->delete($row);
                } catch (Throwable $e) {
                    Log::warning('Nexora subdomains: could not remove ' . $row->name . '.' . $row->domain . ': ' . $e->getMessage());
                }
            }
        } catch (Throwable) {
            // table missing before the migration ran
        }
    }

    /* ------------------------------------------------------------------ Cloudflare */

    private function token(): string
    {
        return trim($this->setting('subdomains_cf_client_secret'));
    }

    private function cf(): PendingRequest
    {
        return Http::timeout(15)->connectTimeout(8)->withToken($this->token())->acceptJson()->asJson()
            ->withHeaders(['User-Agent' => 'Nexora-Panel-Subdomains/1.0']);
    }

    private function comment(Server $server): string
    {
        return 'Nexora panel: server ' . $server->uuidShort;
    }

    /** Zone id of the domain: the domain itself or the nearest parent that is a Cloudflare zone. */
    private function zoneFor(string $domain, bool $fresh = false): string
    {
        $key = 'nexora:cf-zone:' . sha1($this->token() . '|' . $domain);
        if (! $fresh && ($cached = Cache::get($key))) {
            return (string) $cached;
        }
        $parts = explode('.', $domain);
        while (count($parts) >= 2) {
            $name = implode('.', $parts);
            $res = $this->cf()->get(self::API . '/zones', ['name' => $name, 'per_page' => 1]);
            if ($res->status() === 401 || $res->status() === 403) {
                throw new RuntimeException('Cloudflare refused the API token. It needs Zone → DNS → Edit (and Zone → Zone → Read).');
            }
            $id = (string) ($res->json('result.0.id') ?? '');
            if ($id !== '') {
                Cache::put($key, $id, now()->addHours(12));

                return $id;
            }
            array_shift($parts);
        }

        throw new RuntimeException('No Cloudflare zone found for this domain with this token.');
    }

    /** @return list<array<string, mixed>> */
    private function existing(string $zone, string $fqdn): array
    {
        $res = $this->cf()->get(self::API . "/zones/{$zone}/dns_records", ['name' => $fqdn, 'per_page' => 5]);

        return $res->successful() ? (array) ($res->json('result') ?? []) : [];
    }

    private function createRecord(string $zone, array $record): string
    {
        $res = $this->cf()->post(self::API . "/zones/{$zone}/dns_records", $record);
        $id = (string) ($res->json('result.id') ?? '');
        if (! $res->successful() || $id === '') {
            $error = (string) ($res->json('errors.0.message') ?? ('HTTP ' . $res->status()));
            throw new RuntimeException('Cloudflare: ' . mb_substr($error, 0, 200));
        }

        return $id;
    }

    private function deleteRecord(string $zone, string $id): void
    {
        try {
            $this->cf()->delete(self::API . "/zones/{$zone}/dns_records/{$id}");
        } catch (Throwable) {
            // already gone, or Cloudflare unreachable: the hourly cleanup does not retry orphans in Cloudflare
        }
    }

    /** @return list<int> */
    private function eggList(string $key): array
    {
        return array_values(array_filter(array_map('intval', explode(',', $this->settings->get($key)))));
    }
}
