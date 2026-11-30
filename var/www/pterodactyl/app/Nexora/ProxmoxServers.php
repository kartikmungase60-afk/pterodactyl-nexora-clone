<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:13f4cc2bb1
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

/**
 * Proxmox VPS & Dedicated servers (Theme Editor -> Addons -> Proxmox).
 *
 * A row in nexora_proxmox_servers is one machine of a user:
 *   virt = qemu  a KVM virtual machine (VPS, or a "dedicated" VM with whole-host resources)
 *   virt = lxc   an existing LXC container (linked, not created)
 *   virt = node  a whole Proxmox node: bare metal given to one customer (Dedicated)
 *
 * New VMs are cloned from a cloud-init template. Proxmox works in tasks (UPIDs), so creating a VM is a
 * small state machine that is moved forward by advance(): on every status request of the page and once
 * a minute from the panel's scheduler. Each step is short, nothing blocks a request for long.
 *
 *   stop -> stopping -> destroy -> destroying     (reinstall only: the old VM goes first, same VMID)
 *   clone -> cloning -> configure -> resizing -> start -> booting -> done
 */
final class ProxmoxServers
{
    public const string TABLE = 'nexora_proxmox_servers';
    public const string ACTIVITY = 'nexora_proxmox_activity';

    /** Steps that wait for a Proxmox task. */
    private const array WAITING = ['stopping', 'destroying', 'cloning', 'resizing', 'booting'];

    public function __construct(private Proxmox $pve, private NexoraSettings $settings) {}

    public static function make(): self
    {
        return new self(Proxmox::make(), app(NexoraSettings::class));
    }

    public function pve(): Proxmox
    {
        return $this->pve;
    }

    /* ------------------------------------------------------------ lookup */

    public function find(string $short): ?object
    {
        if (! preg_match('/^[a-z0-9]{8}$/', $short) && ! Str::isUuid($short)) {
            return null;
        }

        return DB::table(self::TABLE)->where('short', $short)->orWhere('uuid', $short)->first();
    }

    public function findId(int $id): ?object
    {
        return DB::table(self::TABLE)->where('id', $id)->first();
    }

    /* ------------------------------------------------------------ output */

    /** @return array<string, mixed> what owners (and admins) see */
    public function out(object $r, bool $admin = false): array
    {
        $owner = null;
        if ($admin) {
            $u = DB::table('users')->where('id', $r->owner_id)->first(['id', 'username', 'email', 'name_first', 'name_last']);
            $owner = $u ? ['id' => (int) $u->id, 'username' => (string) $u->username, 'email' => (string) $u->email, 'name' => trim($u->name_first . ' ' . $u->name_last)] : null;
        }
        $virt = (string) $r->virt;

        return [
            'id' => (string) $r->short,
            'uuid' => (string) $r->uuid,
            'name' => (string) $r->name,
            'description' => (string) ($r->description ?? ''),
            'kind' => (string) $r->kind,
            'virt' => $virt,
            'node' => (string) $r->node,
            'vmid' => $r->vmid !== null ? (int) $r->vmid : null,
            'os' => (string) $r->os !== '' ? (string) $r->os : ($virt === 'node' ? 'proxmox' : 'linux'),
            'osLabel' => (string) $r->os_label,
            'hostname' => (string) $r->hostname,
            'username' => (string) $r->username,
            'cores' => (int) $r->cores,
            'memory' => (int) $r->memory,
            'disk' => (int) $r->disk,
            'bandwidth' => (int) $r->bandwidth,
            'ip' => (string) ($r->ip ?? ''),
            'gateway' => (string) ($r->gateway ?? ''),
            'cidr' => $r->cidr !== null ? (int) $r->cidr : null,
            'ip6' => (string) ($r->ip6 ?? ''),
            'status' => (string) $r->status,
            'step' => (string) ($r->step ?? ''),
            'progress' => $this->progress((string) $r->status, (string) ($r->step ?? '')),
            // Proxmox error details (node names, storage, task log) are for administrators only.
            'error' => $admin && $r->status === 'failed' ? (string) ($r->error ?? '') : '',
            'hasPassword' => ($this->pending($r)['password'] ?? '') !== '',
            'features' => $this->features($r),
            'createdAt' => $r->created_at ? date(DATE_ATOM, strtotime((string) $r->created_at)) : null,
            'suspendedAt' => $r->suspended_at ? date(DATE_ATOM, strtotime((string) $r->suspended_at)) : null,
            'owner' => $owner,
            'adminId' => $admin ? (int) $r->id : null,
        ];
    }

    /** What the page may offer for this machine (also checked again by every endpoint). */
    public function features(object $r): array
    {
        $s = $this->settings;
        $guest = in_array($r->virt, ['qemu', 'lxc'], true);

        return [
            'power' => $s->get('proxmox_user_power', '1') === '1',
            'start' => $guest,
            'reset' => $r->virt === 'qemu',
            'snapshots' => $guest && $s->get('proxmox_user_snapshots', '1') === '1',
            'snapshotLimit' => max(1, min(20, (int) $s->get('proxmox_snapshot_limit', '3'))),
            'reinstall' => $r->virt === 'qemu' && $s->get('proxmox_user_reinstall', '1') === '1',
            'password' => $r->virt === 'qemu' && $s->get('proxmox_user_password', '1') === '1',
        ];
    }

    private function progress(string $status, string $step): int
    {
        if ($status !== 'provisioning') {
            return $status === 'active' || $status === 'suspended' ? 100 : 0;
        }

        return match ($step) {
            'stop', 'stopping' => 5,
            'destroy', 'destroying' => 12,
            'clone' => 18,
            'cloning' => 40,
            'configure' => 62,
            'resizing' => 72,
            'start' => 84,
            'booting' => 94,
            default => 10,
        };
    }

    /* ------------------------------------------------------------ pending (encrypted) */

    /** @return array<string, mixed> */
    public function pending(object $r): array
    {
        $raw = (string) ($r->pending ?? '');
        if ($raw === '') {
            return [];
        }
        try {
            $data = json_decode(Crypt::decryptString($raw), true);
        } catch (Throwable) {
            return [];
        }

        return is_array($data) ? $data : [];
    }

    private function encodePending(array $data): ?string
    {
        $data = array_filter($data, static fn ($v) => $v !== null && $v !== '');

        return $data === [] ? null : Crypt::encryptString((string) json_encode($data));
    }

    /* ------------------------------------------------------------ activity */

    public function log(int $serverId, ?int $userId, string $event, string $detail = ''): void
    {
        try {
            DB::table(self::ACTIVITY)->insert([
                'server_id' => $serverId,
                'user_id' => $userId,
                'event' => mb_substr($event, 0, 48),
                'detail' => mb_substr($detail, 0, 255),
                'ip' => request()?->ip(),
                'created_at' => now(),
            ]);
        } catch (Throwable) {
            // never break an action because the log could not be written
        }
    }

    /** @return list<array<string, mixed>> */
    public function activity(int $serverId, int $limit = 50): array
    {
        return DB::table(self::ACTIVITY . ' as a')
            ->leftJoin('users as u', 'u.id', '=', 'a.user_id')
            ->where('a.server_id', $serverId)
            ->orderByDesc('a.id')
            ->limit($limit)
            ->get(['a.id', 'a.event', 'a.detail', 'a.ip', 'a.created_at', 'u.username'])
            ->map(static fn ($a) => [
                'id' => (int) $a->id,
                'event' => (string) $a->event,
                'detail' => (string) $a->detail,
                'ip' => (string) ($a->ip ?? ''),
                'user' => (string) ($a->username ?? 'System'),
                'at' => $a->created_at ? date(DATE_ATOM, strtotime((string) $a->created_at)) : null,
            ])->all();
    }

    /* ------------------------------------------------------------ create */

    /**
     * Admin -> Servers -> New server -> Proxmox. $d is validated by the controller.
     *
     * mode = clone   new KVM VM from a template (cloud-init)
     * mode = link    an existing VM / container (vmid) is given to the user as it is
     * mode = node    a whole node (dedicated hardware)
     */
    public function create(array $d, int $adminId): object
    {
        $mode = (string) $d['mode'];
        $node = Proxmox::safeNode((string) $d['node']);
        $virt = $mode === 'node' ? 'node' : ($mode === 'link' ? ((string) ($d['virt'] ?? 'qemu') === 'lxc' ? 'lxc' : 'qemu') : 'qemu');
        $vmid = null;
        $os = '';
        $osLabel = '';
        $cores = (int) ($d['cores'] ?? 1);
        $memory = (int) ($d['memory'] ?? 1024);
        $disk = (int) ($d['disk'] ?? 20);

        if ($mode === 'clone') {
            $vmid = (int) ($d['vmid'] ?? 0) ?: $this->pve->nextId();
            $tpl = $this->templateInfo($node, (int) $d['template']);
            $os = $tpl['os'];
            $osLabel = $tpl['label'];
            if (DB::table(self::TABLE)->where('node', $node)->where('vmid', $vmid)->exists()) {
                throw new ProxmoxException("VMID $vmid is already used by another Nexora server.");
            }
        } elseif ($mode === 'link') {
            $vmid = (int) $d['vmid'];
            $cfg = (array) $this->pve->get(Proxmox::guestPath($node, $virt, $vmid) . '/config');
            $name = (string) ($cfg['name'] ?? $cfg['hostname'] ?? '');
            $os = ProxmoxOs::guess($name . ' ' . (string) ($cfg['ostype'] ?? ''));
            $osLabel = $os !== 'linux' ? ProxmoxOs::label($name) : (str_starts_with((string) ($cfg['ostype'] ?? ''), 'win') ? 'Windows' : 'Linux');
            if (str_starts_with((string) ($cfg['ostype'] ?? ''), 'win')) {
                $os = 'windows';
            }
            $cores = max(1, (int) ($cfg['cores'] ?? 1) * max(1, (int) ($cfg['sockets'] ?? 1)));
            $memory = max(16, (int) ($cfg['memory'] ?? 512));
            $disk = $this->diskSize($cfg, $virt);
            if (DB::table(self::TABLE)->where('node', $node)->where('vmid', $vmid)->where('virt', $virt)->exists()) {
                throw new ProxmoxException("This guest ($vmid) is already linked to a Nexora server.");
            }
        } else {
            $st = (array) $this->pve->get("/nodes/$node/status");
            $cores = (int) ($st['cpuinfo']['cpus'] ?? $cores);
            $memory = (int) round(((int) ($st['memory']['total'] ?? 0)) / 1048576) ?: $memory;
            $disk = (int) round(((int) ($st['rootfs']['total'] ?? 0)) / 1073741824) ?: $disk;
            $os = 'proxmox';
            $osLabel = 'Proxmox VE ' . (string) ($st['pveversion'] ?? '');
            $osLabel = trim((string) preg_replace('#pve-manager/([\d.]+).*#', '$1', $osLabel));
        }

        $short = $this->newShort();
        $hostname = $this->hostname((string) ($d['hostname'] ?? ''), (string) $d['name'], $short);
        $password = (string) ($d['password'] ?? '');

        $id = DB::table(self::TABLE)->insertGetId([
            'uuid' => (string) Str::uuid(),
            'short' => $short,
            'name' => mb_substr(trim((string) $d['name']), 0, 80),
            'description' => ($desc = trim((string) ($d['description'] ?? ''))) !== '' ? mb_substr($desc, 0, 255) : null,
            'owner_id' => (int) $d['owner'],
            'kind' => $d['kind'] === 'dedicated' ? 'dedicated' : 'vps',
            'virt' => $virt,
            'node' => $node,
            'vmid' => $vmid,
            'template_vmid' => $mode === 'clone' ? (int) $d['template'] : null,
            'os' => $os,
            'os_label' => mb_substr($osLabel, 0, 80),
            'hostname' => $hostname,
            'username' => $mode === 'clone' ? $this->username((string) ($d['username'] ?? 'root')) : (string) ($d['username'] ?? 'root'),
            'cores' => max(1, min(512, $cores)),
            'memory' => max(16, $memory),
            'disk' => max(1, $disk),
            'bandwidth' => max(0, (int) ($d['bandwidth'] ?? 0)),
            'ip' => ($d['ip'] ?? '') !== '' ? (string) $d['ip'] : null,
            'gateway' => ($d['gateway'] ?? '') !== '' ? (string) $d['gateway'] : null,
            'cidr' => ($d['ip'] ?? '') !== '' && ($d['ip'] ?? '') !== 'dhcp' ? max(1, min(128, (int) ($d['cidr'] ?? 24))) : null,
            'ip6' => ($d['ip6'] ?? '') !== '' ? (string) $d['ip6'] : null,
            'status' => $mode === 'clone' ? 'provisioning' : 'active',
            'step' => $mode === 'clone' ? 'clone' : null,
            'pending' => $this->encodePending([
                'password' => $password,
                'sshkeys' => (string) ($d['sshkeys'] ?? ''),
                'storage' => (string) ($d['storage'] ?? ''),
                'bridge' => (string) ($d['bridge'] ?? ''),
                'start' => ! empty($d['start']) ? '1' : '0',
            ]),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->log($id, $adminId, 'server:create', match ($mode) {
            'clone' => "New VM $vmid on $node from template {$d['template']}",
            'link' => strtoupper($virt) . " $vmid on $node linked",
            default => "Node $node linked as dedicated server",
        });

        $row = $this->findId($id);
        if ($mode === 'clone' && $row) {
            $this->advance($row);
            $row = $this->findId($id);
        }

        return $row;
    }

    /** @return array{os: string, label: string} */
    private function templateInfo(string $node, int $vmid): array
    {
        $cfg = (array) $this->pve->get(Proxmox::guestPath($node, 'qemu', $vmid) . '/config');
        if (empty($cfg['template'])) {
            throw new ProxmoxException("VM $vmid on $node is not a template. Convert a cloud-init VM to a template first (right click -> Convert to template).");
        }
        $name = (string) ($cfg['name'] ?? "template-$vmid");
        $os = ProxmoxOs::guess($name);
        if ($os === 'linux' && str_starts_with((string) ($cfg['ostype'] ?? ''), 'win')) {
            $os = 'windows';
        }

        return ['os' => $os, 'label' => $this->templateLabel($vmid, $name)];
    }

    /** Label from Theme Editor -> Proxmox -> OS Templates ("9000 = Ubuntu 24.04"), else from the name. */
    public function templateLabel(int $vmid, string $name): string
    {
        $label = $this->templateNames()[$vmid] ?? '';

        return $label !== '' ? $label : ProxmoxOs::label($name);
    }

    /** @return array<int, string> template VMID => label (empty = every template on the node is offered) */
    public function templateNames(): array
    {
        $out = [];
        foreach (preg_split('/\r?\n/', $this->settings->get('proxmox_templates')) ?: [] as $line) {
            if (preg_match('/^\s*(\d{2,9})\s*(?:[=|:,-]\s*(.*))?$/', $line, $m)) {
                $out[(int) $m[1]] = trim($m[2] ?? '') !== '' ? mb_substr(trim($m[2]), 0, 80) : '';
            }
        }

        return $out;
    }

    private function diskSize(array $cfg, string $virt): int
    {
        $keys = $virt === 'lxc' ? ['rootfs'] : $this->diskKeys($cfg);
        foreach ($keys as $k) {
            if (preg_match('/size=(\d+(?:\.\d+)?)([KMGT]?)/i', (string) ($cfg[$k] ?? ''), $m)) {
                return (int) max(1, round(self::toGiB((float) $m[1], strtoupper($m[2]))));
            }
        }

        return 1;
    }

    private static function toGiB(float $n, string $unit): float
    {
        return match ($unit) {
            'T' => $n * 1024,
            'M' => $n / 1024,
            'K' => $n / 1048576,
            '' => $n / 1073741824,
            default => $n,
        };
    }

    /** Disk keys of a QEMU config, boot disk first. @return list<string> */
    private function diskKeys(array $cfg): array
    {
        $keys = [];
        if (preg_match('/order=([^,]+)/', (string) ($cfg['boot'] ?? ''), $m)) {
            foreach (explode(';', $m[1]) as $k) {
                $keys[] = trim($k);
            }
        } elseif (isset($cfg['bootdisk'])) {
            $keys[] = (string) $cfg['bootdisk'];
        }
        foreach (['scsi', 'virtio', 'sata', 'ide'] as $bus) {
            for ($i = 0; $i < 16; $i++) {
                $keys[] = $bus . $i;
            }
        }
        $keys = array_values(array_unique($keys));

        return array_values(array_filter($keys, static function (string $k) use ($cfg): bool {
            $v = (string) ($cfg[$k] ?? '');

            return preg_match('/^(scsi|virtio|sata|ide)\d+$/', $k) === 1 && $v !== '' && ! str_contains($v, 'media=cdrom') && ! str_contains($v, 'cloudinit');
        }));
    }

    private function newShort(): string
    {
        do {
            $short = strtolower(Str::random(8));
            $short = (string) preg_replace('/[^a-z0-9]/', 'x', $short);
        } while (DB::table(self::TABLE)->where('short', $short)->exists());

        return $short;
    }

    public function hostname(string $hostname, string $name, string $short): string
    {
        $h = strtolower(trim($hostname !== '' ? $hostname : $name));
        $h = (string) preg_replace('/[^a-z0-9.-]+/', '-', $h);
        $h = trim((string) preg_replace('/-{2,}/', '-', $h), '-.');

        return $h !== '' ? mb_substr($h, 0, 63) : 'vps-' . $short;
    }

    private function username(string $u): string
    {
        $u = strtolower(trim($u));

        return preg_match('/^[a-z_][a-z0-9_-]{0,31}$/', $u) ? $u : 'root';
    }

    /* ------------------------------------------------------------ provisioning */

    /** Moves provisioning one or more steps forward. Safe to call often and from several places. */
    public function advance(object $r): object
    {
        if ($r->status !== 'provisioning') {
            return $r;
        }
        $lock = Cache::lock('nexora-proxmox-' . $r->id, 60);
        if (! $lock->get()) {
            return $r;
        }
        try {
            // A few quick steps per call (e.g. configure -> resize -> start), never a long wait.
            for ($i = 0; $i < 4 && $r && $r->status === 'provisioning'; $i++) {
                $before = (string) $r->step;
                $this->step($r);
                $r = $this->findId((int) $r->id);
                if (! $r || (string) $r->step === $before || in_array((string) $r->step, self::WAITING, true)) {
                    break;
                }
            }
        } catch (ProxmoxException $e) {
            $this->fail($r, $e->getMessage());
        } catch (Throwable $e) {
            Log::warning('Nexora Proxmox provisioning: ' . $e->getMessage());
            $this->fail($r, 'Unexpected error: ' . $e->getMessage());
        } finally {
            $lock->release();
        }

        return $this->findId((int) $r->id) ?? $r;
    }

    private function set(object $r, array $values): void
    {
        DB::table(self::TABLE)->where('id', $r->id)->update($values + ['updated_at' => now()]);
    }

    private function fail(object $r, string $message): void
    {
        $this->set($r, ['status' => 'failed', 'error' => mb_substr($message, 0, 2000), 'task' => null]);
        $this->log((int) $r->id, null, 'server:failed', mb_substr($message, 0, 255));
    }

    /** Waits for the task in $r->task; returns true when it finished fine, false while it runs. */
    private function taskDone(object $r): bool
    {
        if (! $r->task) {
            return true;
        }
        $t = $this->pve->task((string) $r->node, (string) $r->task);
        if ($t['running']) {
            // A task that never ends (stuck lock): give up after 30 minutes.
            if (strtotime((string) $r->updated_at) < time() - 1800) {
                throw new ProxmoxException('The Proxmox task is taking too long (' . $r->step . '). Check the task log in Proxmox.');
            }

            return false;
        }
        if (! $t['ok']) {
            $log = $this->pve->taskLog((string) $r->node, (string) $r->task);
            throw new ProxmoxException('Proxmox task failed during "' . $r->step . '": ' . $t['exit'] . ($log !== '' ? "\n" . $log : ''));
        }

        return true;
    }

    private function step(object $r): void
    {
        $node = (string) $r->node;
        $vmid = (int) $r->vmid;
        $path = Proxmox::guestPath($node, 'qemu', $vmid);
        $p = $this->pending($r);

        switch ((string) $r->step) {
            // ---- reinstall: stop and destroy the old VM (same VMID is reused)
            case 'stop':
                $status = $this->guestStatusOrNull($node, 'qemu', $vmid);
                if ($status === null) {
                    $this->set($r, ['step' => 'clone', 'task' => null]);
                    break;
                }
                if (($status['status'] ?? '') === 'running') {
                    $upid = (string) $this->pve->post("$path/status/stop", ['skiplock' => 1]);
                    $this->set($r, ['step' => 'stopping', 'task' => $upid]);
                } else {
                    $this->set($r, ['step' => 'destroy', 'task' => null]);
                }
                break;
            case 'stopping':
                if ($this->taskDone($r)) {
                    $this->set($r, ['step' => 'destroy', 'task' => null]);
                }
                break;
            case 'destroy':
                $upid = (string) $this->pve->delete($path, ['purge' => 1, 'destroy-unreferenced-disks' => 1, 'skiplock' => 1]);
                $this->set($r, ['step' => 'destroying', 'task' => $upid]);
                break;
            case 'destroying':
                if ($this->taskDone($r)) {
                    $this->set($r, ['step' => 'clone', 'task' => null]);
                }
                break;

            // ---- create
            case 'clone':
                if ($this->guestStatusOrNull($node, 'qemu', $vmid) !== null) {
                    throw new ProxmoxException("VMID $vmid already exists on $node. Pick another VMID (or leave it empty for the next free one).");
                }
                $params = [
                    'newid' => $vmid,
                    'name' => mb_substr((string) $r->hostname, 0, 63),
                    'full' => 1,
                    'description' => 'Nexora: ' . $r->name . ' (' . $r->uuid . ')',
                ];
                if (($p['storage'] ?? '') !== '') {
                    $params['storage'] = (string) $p['storage'];
                }
                $upid = (string) $this->pve->post(Proxmox::guestPath($node, 'qemu', (int) $r->template_vmid) . '/clone', $params);
                $this->set($r, ['step' => 'cloning', 'task' => $upid]);
                break;
            case 'cloning':
                if ($this->taskDone($r)) {
                    $this->set($r, ['step' => 'configure', 'task' => null]);
                }
                break;
            case 'configure':
                $cfg = (array) $this->pve->get("$path/config");
                $params = [
                    'cores' => (int) $r->cores,
                    'sockets' => 1,
                    'memory' => (int) $r->memory,
                    'onboot' => 1,
                    'ciuser' => (string) $r->username,
                    'ipconfig0' => $this->ipconfig($r),
                ];
                if (($p['password'] ?? '') !== '') {
                    $params['cipassword'] = (string) $p['password'];
                }
                if (($p['sshkeys'] ?? '') !== '') {
                    // Proxmox wants the keys URL-encoded (spaces as %20).
                    $params['sshkeys'] = rawurlencode(trim((string) $p['sshkeys']));
                }
                $dns = trim($this->settings->get('proxmox_nameservers'));
                if ($dns !== '') {
                    $params['nameserver'] = (string) preg_replace('/[\s,]+/', ' ', $dns);
                }
                $bridge = (string) (($p['bridge'] ?? '') !== '' ? $p['bridge'] : $this->settings->get('proxmox_bridge'));
                if ($bridge !== '' && preg_match('/^[A-Za-z0-9._-]{1,32}$/', $bridge)) {
                    $net = (string) ($cfg['net0'] ?? 'virtio');
                    $params['net0'] = str_contains($net, 'bridge=')
                        ? (string) preg_replace('/bridge=[^,]+/', 'bridge=' . $bridge, $net)
                        : rtrim($net, ',') . ',bridge=' . $bridge;
                }
                $this->pve->put("$path/config", $params);

                // Grow the boot disk to the plan size (Proxmox can only grow disks).
                $keys = $this->diskKeys($cfg);
                $current = $this->diskSize($cfg, 'qemu');
                if ($keys !== [] && (int) $r->disk > $current) {
                    $upid = $this->pve->put("$path/resize", ['disk' => $keys[0], 'size' => (int) $r->disk . 'G']);
                    $this->set($r, ['step' => 'resizing', 'task' => is_string($upid) && str_starts_with($upid, 'UPID:') ? $upid : null]);
                } else {
                    if ($keys !== [] && (int) $r->disk < $current) {
                        $this->set($r, ['disk' => $current]);
                    }
                    $this->set($r, ['step' => 'start', 'task' => null]);
                }
                break;
            case 'resizing':
                if ($this->taskDone($r)) {
                    $this->set($r, ['step' => 'start', 'task' => null]);
                }
                break;
            case 'start':
                if (($p['start'] ?? '1') === '1') {
                    $upid = (string) $this->pve->post("$path/status/start");
                    $this->set($r, ['step' => 'booting', 'task' => $upid]);
                } else {
                    $this->finish($r, $p);
                }
                break;
            case 'booting':
                if ($this->taskDone($r)) {
                    $this->finish($r, $p);
                }
                break;
            default:
                $this->set($r, ['step' => 'clone', 'task' => null]);
        }
    }

    private function finish(object $r, array $p): void
    {
        // The password stays (encrypted) so the owner can look it up; everything else is cleared.
        $this->set($r, [
            'status' => 'active', 'step' => null, 'task' => null, 'error' => null,
            'pending' => $this->encodePending(['password' => $p['password'] ?? '']),
        ]);
        $this->log((int) $r->id, null, 'server:ready', 'VM ' . $r->vmid . ' is ready');
    }

    private function ipconfig(object $r): string
    {
        $parts = [];
        $ip = (string) ($r->ip ?? '');
        if ($ip === '' || $ip === 'dhcp') {
            $parts[] = 'ip=dhcp';
        } else {
            $parts[] = 'ip=' . $ip . '/' . (int) ($r->cidr ?? 24);
            if ((string) ($r->gateway ?? '') !== '') {
                $parts[] = 'gw=' . $r->gateway;
            }
        }
        $ip6 = trim((string) ($r->ip6 ?? ''));
        if ($ip6 === 'auto' || $ip6 === 'dhcp') {
            $parts[] = 'ip6=' . $ip6;
        } elseif ($ip6 !== '' && preg_match('#^([0-9a-f:]+/\d{1,3})(?:\s+via\s+([0-9a-f:]+))?$#i', $ip6, $m)) {
            $parts[] = 'ip6=' . $m[1];
            if (! empty($m[2])) {
                $parts[] = 'gw6=' . $m[2];
            }
        }

        return implode(',', $parts);
    }

    private function guestStatusOrNull(string $node, string $virt, int $vmid): ?array
    {
        try {
            return (array) $this->pve->get(Proxmox::guestPath($node, $virt, $vmid) . '/status/current');
        } catch (ProxmoxException $e) {
            if (preg_match('/does not exist|no such VM/i', $e->getMessage())) {
                return null;
            }
            throw $e;
        }
    }

    /** Once a minute (scheduler): moves every machine that is being set up. */
    public static function tick(): void
    {
        try {
            $settings = app(NexoraSettings::class);
            if (! $settings->bool('proxmox_enabled')) {
                return;
            }
            $self = self::make();
            foreach (DB::table(self::TABLE)->where('status', 'provisioning')->limit(25)->get() as $r) {
                $self->advance($r);
            }
        } catch (Throwable $e) {
            Log::warning('Nexora Proxmox tick: ' . $e->getMessage());
        }
    }

    /* ------------------------------------------------------------ live data */

    /** Live status for the page (polled every few seconds). */
    public function status(object $r): array
    {
        if ($r->virt === 'node') {
            $s = (array) $this->pve->get('/nodes/' . Proxmox::safeNode((string) $r->node) . '/status');
            $cores = (int) ($s['cpuinfo']['cpus'] ?? $r->cores);

            return [
                'state' => 'running',
                'cpu' => round((float) ($s['cpu'] ?? 0) * 100, 2),
                'cores' => $cores,
                'memory' => (int) ($s['memory']['used'] ?? 0),
                'memoryMax' => (int) ($s['memory']['total'] ?? 0),
                'disk' => (int) ($s['rootfs']['used'] ?? 0),
                'diskMax' => (int) ($s['rootfs']['total'] ?? 0),
                'netin' => null,
                'netout' => null,
                'diskread' => null,
                'diskwrite' => null,
                'uptime' => (int) ($s['uptime'] ?? 0),
                'load' => array_map('floatval', (array) ($s['loadavg'] ?? [])),
                'cpuModel' => (string) ($s['cpuinfo']['model'] ?? ''),
                'kernel' => (string) ($s['kversion'] ?? ''),
                'lock' => '',
                'agent' => false,
                'time' => time(),
            ];
        }

        $s = (array) $this->pve->get(Proxmox::guestPath((string) $r->node, (string) $r->virt, (int) $r->vmid) . '/status/current');
        $running = ($s['status'] ?? '') === 'running';
        $qmp = (string) ($s['qmpstatus'] ?? '');

        return [
            'state' => $running ? ($qmp === 'paused' ? 'paused' : 'running') : 'stopped',
            'cpu' => round((float) ($s['cpu'] ?? 0) * 100, 2),
            'cores' => (int) ($s['cpus'] ?? $r->cores),
            'memory' => (int) ($s['mem'] ?? 0),
            'memoryMax' => (int) ($s['maxmem'] ?? ((int) $r->memory * 1048576)),
            'disk' => (int) ($s['disk'] ?? 0),
            'diskMax' => (int) ($s['maxdisk'] ?? ((int) $r->disk * 1073741824)),
            'netin' => (int) ($s['netin'] ?? 0),
            'netout' => (int) ($s['netout'] ?? 0),
            'diskread' => (int) ($s['diskread'] ?? 0),
            'diskwrite' => (int) ($s['diskwrite'] ?? 0),
            'uptime' => (int) ($s['uptime'] ?? 0),
            'load' => [],
            'cpuModel' => '',
            'kernel' => '',
            'lock' => (string) ($s['lock'] ?? ''),
            'agent' => ! empty($s['agent']),
            'time' => time(),
        ];
    }

    /** History from Proxmox's RRD: hour (1 min steps), day, week, month, year. */
    public function rrd(object $r, string $timeframe): array
    {
        $timeframe = in_array($timeframe, ['hour', 'day', 'week', 'month', 'year'], true) ? $timeframe : 'hour';
        $path = $r->virt === 'node'
            ? '/nodes/' . Proxmox::safeNode((string) $r->node) . '/rrddata'
            : Proxmox::guestPath((string) $r->node, (string) $r->virt, (int) $r->vmid) . '/rrddata';
        $rows = (array) $this->pve->get($path, ['timeframe' => $timeframe, 'cf' => 'AVERAGE']);

        $out = [];
        foreach ($rows as $p) {
            if (! is_array($p) || ! isset($p['time'])) {
                continue;
            }
            $out[] = [
                't' => (int) $p['time'],
                'cpu' => isset($p['cpu']) ? round((float) $p['cpu'] * 100, 2) : null,
                'mem' => isset($p['mem']) ? (int) $p['mem'] : (isset($p['memused']) ? (int) $p['memused'] : null),
                'memMax' => isset($p['maxmem']) ? (int) $p['maxmem'] : (isset($p['memtotal']) ? (int) $p['memtotal'] : null),
                'netin' => isset($p['netin']) ? (float) $p['netin'] : null,
                'netout' => isset($p['netout']) ? (float) $p['netout'] : null,
                'read' => isset($p['diskread']) ? (float) $p['diskread'] : null,
                'write' => isset($p['diskwrite']) ? (float) $p['diskwrite'] : null,
            ];
        }

        return $out;
    }

    /** First IPv4 the guest agent reports (VMs on DHCP), cached for 5 minutes. */
    public function agentIp(object $r): string
    {
        if ($r->virt !== 'qemu' || ! $r->vmid) {
            return '';
        }

        return (string) Cache::remember('nexora-proxmox-ip-' . $r->id, 300, function () use ($r): string {
            try {
                $res = (array) $this->pve->get(Proxmox::guestPath((string) $r->node, 'qemu', (int) $r->vmid) . '/agent/network-get-interfaces');
            } catch (Throwable) {
                return '';
            }
            foreach ((array) ($res['result'] ?? []) as $if) {
                if (($if['name'] ?? '') === 'lo') {
                    continue;
                }
                foreach ((array) ($if['ip-addresses'] ?? []) as $a) {
                    $ip = (string) ($a['ip-address'] ?? '');
                    if (($a['ip-address-type'] ?? '') === 'ipv4' && ! str_starts_with($ip, '127.') && ! str_starts_with($ip, '169.254.')) {
                        return $ip;
                    }
                }
            }

            return '';
        });
    }

    /* ------------------------------------------------------------ actions */

    /** Waits up to $seconds for a task; returns true when done fine. */
    public function wait(string $node, mixed $upid, int $seconds = 15): bool
    {
        if (! is_string($upid) || ! str_starts_with($upid, 'UPID:')) {
            return true;
        }
        $until = time() + $seconds;
        do {
            $t = $this->pve->task($node, $upid);
            if (! $t['running']) {
                if (! $t['ok']) {
                    throw new ProxmoxException('Proxmox: ' . ($t['exit'] !== '' ? $t['exit'] : 'the task failed.'));
                }

                return true;
            }
            usleep(700_000);
        } while (time() < $until);

        return false;
    }

    public function power(object $r, string $action): void
    {
        if ($r->virt === 'node') {
            if (! in_array($action, ['reboot', 'shutdown'], true)) {
                throw new ProxmoxException('A dedicated node can only be rebooted or shut down from here. Power it on with IPMI / your provider.');
            }
            $this->pve->post('/nodes/' . Proxmox::safeNode((string) $r->node) . '/status', ['command' => $action]);

            return;
        }
        $allowed = $r->virt === 'lxc' ? ['start', 'shutdown', 'reboot', 'stop'] : ['start', 'shutdown', 'reboot', 'stop', 'reset'];
        if (! in_array($action, $allowed, true)) {
            throw new ProxmoxException('Unknown power action.');
        }
        $params = $action === 'shutdown' ? ['timeout' => 90, 'forceStop' => 1] : [];
        $this->pve->post(Proxmox::guestPath((string) $r->node, (string) $r->virt, (int) $r->vmid) . "/status/$action", $params);
    }

    /** @return list<array<string, mixed>> */
    public function snapshots(object $r): array
    {
        $list = (array) $this->pve->get(Proxmox::guestPath((string) $r->node, (string) $r->virt, (int) $r->vmid) . '/snapshot');
        $out = [];
        foreach ($list as $s) {
            if (! is_array($s) || ($s['name'] ?? '') === 'current') {
                continue;
            }
            $out[] = [
                'name' => (string) $s['name'],
                'description' => trim((string) ($s['description'] ?? '')),
                'time' => isset($s['snaptime']) ? date(DATE_ATOM, (int) $s['snaptime']) : null,
                'ram' => ! empty($s['vmstate']),
                'parent' => (string) ($s['parent'] ?? ''),
            ];
        }
        usort($out, static fn ($a, $b) => strcmp((string) $b['time'], (string) $a['time']));

        return $out;
    }

    public function snapshot(object $r, string $name, string $description): bool
    {
        $upid = $this->pve->post(Proxmox::guestPath((string) $r->node, (string) $r->virt, (int) $r->vmid) . '/snapshot', [
            'snapname' => $name,
            'description' => $description,
        ]);

        return $this->wait((string) $r->node, $upid, 20);
    }

    public function rollback(object $r, string $name): bool
    {
        $upid = $this->pve->post(Proxmox::guestPath((string) $r->node, (string) $r->virt, (int) $r->vmid) . '/snapshot/' . rawurlencode($name) . '/rollback');

        return $this->wait((string) $r->node, $upid, 25);
    }

    public function deleteSnapshot(object $r, string $name): bool
    {
        $upid = $this->pve->delete(Proxmox::guestPath((string) $r->node, (string) $r->virt, (int) $r->vmid) . '/snapshot/' . rawurlencode($name));

        return $this->wait((string) $r->node, $upid, 20);
    }

    /** Templates the owner may reinstall with. @return list<array{vmid: int, label: string, os: string}> */
    public function reinstallTemplates(object $r): array
    {
        $names = $this->templateNames();
        $out = [];
        foreach ($this->pve->nodeDetails((string) $r->node)['templates'] as $t) {
            if ($names !== [] && ! array_key_exists($t['vmid'], $names)) {
                continue;
            }
            $out[] = ['vmid' => $t['vmid'], 'label' => $this->templateLabel($t['vmid'], $t['name']), 'os' => $t['os']];
        }

        return $out;
    }

    /** Wipes the VM and builds it again from a template (same VMID, IP, plan). */
    public function reinstall(object $r, int $template, string $password, string $sshkeys, int $userId): void
    {
        $allowed = array_column($this->reinstallTemplates($r), null, 'vmid');
        if (! isset($allowed[$template])) {
            throw new ProxmoxException('This template can not be used.');
        }
        $info = $allowed[$template];
        $this->set($r, [
            'status' => 'provisioning', 'step' => 'stop', 'task' => null, 'error' => null,
            'template_vmid' => $template, 'os' => $info['os'], 'os_label' => mb_substr($info['label'], 0, 80),
            'pending' => $this->encodePending(['password' => $password, 'sshkeys' => $sshkeys, 'start' => '1']),
        ]);
        Cache::forget('nexora-proxmox-ip-' . $r->id);
        $this->log((int) $r->id, $userId, 'server:reinstall', $info['label']);
        $this->advance($this->findId((int) $r->id));
    }

    /** New password: through the guest agent when it runs (instant), otherwise cloud-init + reboot. */
    public function setPassword(object $r, string $password): string
    {
        $path = Proxmox::guestPath((string) $r->node, 'qemu', (int) $r->vmid);
        $p = $this->pending($r);
        $how = 'cloud-init';
        try {
            $this->pve->post("$path/agent/set-user-password", ['username' => (string) $r->username, 'password' => $password]);
            $how = 'agent';
        } catch (ProxmoxException) {
            // no agent: fall through to cloud-init
        }
        // Also keep cloud-init in sync, so a reinstall / rebuild of the config keeps the same password.
        $this->pve->put("$path/config", ['cipassword' => $password]);
        if ($how === 'cloud-init') {
            try {
                $this->pve->put("$path/cloudinit");
            } catch (ProxmoxException) {
                // older Proxmox: the drive is regenerated on the next start
            }
            $st = $this->guestStatusOrNull((string) $r->node, 'qemu', (int) $r->vmid);
            if (($st['status'] ?? '') === 'running') {
                $this->pve->post("$path/status/reboot");
                $how = 'reboot';
            }
        }
        $p['password'] = $password;
        $this->set($r, ['pending' => $this->encodePending($p)]);

        return $how;
    }

    public function suspend(object $r, int $adminId): void
    {
        if ($r->virt !== 'node' && $r->vmid) {
            try {
                $st = $this->guestStatusOrNull((string) $r->node, (string) $r->virt, (int) $r->vmid);
                if (($st['status'] ?? '') === 'running') {
                    $this->pve->post(Proxmox::guestPath((string) $r->node, (string) $r->virt, (int) $r->vmid) . '/status/stop');
                }
            } catch (ProxmoxException) {
                // suspended in the panel anyway
            }
        }
        $this->set($r, ['status' => 'suspended', 'suspended_at' => now()]);
        $this->log((int) $r->id, $adminId, 'server:suspend');
    }

    public function unsuspend(object $r, int $adminId): void
    {
        $this->set($r, ['status' => 'active', 'suspended_at' => null]);
        $this->log((int) $r->id, $adminId, 'server:unsuspend');
    }

    /** Removes the server from the panel; with $destroy the VM is stopped and deleted in Proxmox too. */
    public function remove(object $r, bool $destroy): void
    {
        if ($destroy && $r->virt !== 'node' && $r->vmid) {
            $st = $this->guestStatusOrNull((string) $r->node, (string) $r->virt, (int) $r->vmid);
            if ($st !== null) {
                $path = Proxmox::guestPath((string) $r->node, (string) $r->virt, (int) $r->vmid);
                if (($st['status'] ?? '') === 'running') {
                    if (! $this->wait((string) $r->node, $this->pve->post("$path/status/stop", ['skiplock' => 1]), 40)) {
                        throw new ProxmoxException('The VM is still stopping. Try again in a moment.');
                    }
                }
                $this->wait((string) $r->node, $this->pve->delete($path, ['purge' => 1, 'destroy-unreferenced-disks' => 1]), 20);
            }
        }
        DB::table(self::ACTIVITY)->where('server_id', $r->id)->delete();
        DB::table(self::TABLE)->where('id', $r->id)->delete();
        Cache::forget('nexora-proxmox-ip-' . $r->id);
    }

    /** Admin "Retry" after a failed setup: continues from the step that failed. */
    public function retry(object $r, int $adminId): object
    {
        $step = (string) ($r->step ?? 'clone');
        if (in_array($step, self::WAITING, true)) {
            $step = match ($step) {
                'stopping' => 'stop',
                'destroying' => 'destroy',
                'cloning' => 'clone',
                'resizing' => 'configure',
                default => 'start',
            };
        }
        // A clone that failed half way leaves a VM behind: rebuild from the start, replacing it.
        if ($step === 'clone' && $this->guestStatusOrNull((string) $r->node, 'qemu', (int) $r->vmid) !== null) {
            $step = 'stop';
        }
        $this->set($r, ['status' => 'provisioning', 'step' => $step, 'task' => null, 'error' => null]);
        $this->log((int) $r->id, $adminId, 'server:retry', $step);

        return $this->advance($this->findId((int) $r->id));
    }
}
