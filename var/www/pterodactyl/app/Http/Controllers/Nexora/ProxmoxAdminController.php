<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:cf79378e84
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\Proxmox;
use Pterodactyl\Nexora\ProxmoxException;
use Pterodactyl\Nexora\ProxmoxServers;

/**
 * Proxmox VPS & Dedicated - administrator side (Theme Editor -> Addons -> Proxmox). Administrators only.
 *
 *   GET  /nexora/api/admin/proxmox/options           nodes with load, defaults, next free VMID
 *   GET  /nexora/api/admin/proxmox/nodes/{node}      storages, bridges, templates and guests of a node
 *   GET  /nexora/api/admin/proxmox/users?q=          owner search for the create form
 *   GET  /nexora/api/admin/proxmox/servers           every Proxmox server of the panel
 *   POST /nexora/api/admin/proxmox/servers           create (Admin -> Servers -> New server -> Proxmox)
 *   POST /nexora/api/admin/proxmox/servers/{id}/{action}   suspend | unsuspend | retry | delete
 *   POST /nexora/api/admin/proxmox/test              Theme Editor "Test connection" (works while the addon is off)
 */
class ProxmoxAdminController extends Controller
{
    public function __construct(private NexoraSettings $settings) {}

    private function admin(Request $request, bool $needEnabled = true): void
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Administrators only.');
        if ($needEnabled) {
            abort_unless($this->settings->bool('proxmox_enabled'), 404, 'The Proxmox addon is turned off (Theme Editor -> Addons -> Proxmox).');
        }
    }

    private function fail(string $message, int $status = 422): JsonResponse
    {
        return new JsonResponse(['errors' => [['code' => 'ProxmoxException', 'status' => (string) $status, 'detail' => $message]], 'message' => $message], $status);
    }

    public function test(Request $request): JsonResponse
    {
        $this->admin($request, false);
        $result = Proxmox::make()->with([
            'proxmox_url' => (string) $request->input('proxmox_url', ''),
            'proxmox_token_id' => (string) $request->input('proxmox_token_id', ''),
            'proxmox_token_client_secret' => (string) $request->input('proxmox_token_client_secret', ''),
            'proxmox_verify_tls' => (string) $request->input('proxmox_verify_tls', ''),
        ])->test();

        return new JsonResponse($result, $result['ok'] ? 200 : 422);
    }

    public function options(Request $request): JsonResponse
    {
        $this->admin($request);
        $pve = Proxmox::make();
        try {
            $nodes = $pve->nodes();
            $next = $pve->nextId();
        } catch (ProxmoxException $e) {
            return $this->fail($e->getMessage(), 502);
        }

        return new JsonResponse([
            'nodes' => $nodes,
            'nextId' => $next,
            'defaults' => [
                'node' => $this->settings->get('proxmox_default_node'),
                'storage' => $this->settings->get('proxmox_storage'),
                'bridge' => $this->settings->get('proxmox_bridge'),
                'nameservers' => $this->settings->get('proxmox_nameservers'),
            ],
            'web' => $pve->webUrl(),
        ]);
    }

    public function node(Request $request, string $node): JsonResponse
    {
        $this->admin($request);
        $servers = ProxmoxServers::make();
        try {
            $details = $servers->pve()->nodeDetails($node);
        } catch (ProxmoxException $e) {
            return $this->fail($e->getMessage(), 502);
        }
        $names = $servers->templateNames();
        foreach ($details['templates'] as &$t) {
            $t['label'] = $servers->templateLabel($t['vmid'], $t['name']);
            $t['listed'] = $names === [] || array_key_exists($t['vmid'], $names);
        }
        unset($t);
        // Guests already given to a user are marked, so they are not linked twice.
        $used = DB::table(ProxmoxServers::TABLE)->where('node', $node)->whereNotNull('vmid')->pluck('vmid')->map(static fn ($v) => (int) $v)->all();
        foreach ($details['guests'] as &$g) {
            $g['used'] = in_array($g['vmid'], $used, true);
        }
        unset($g);
        $details['nodeUsed'] = DB::table(ProxmoxServers::TABLE)->where('node', $node)->where('virt', 'node')->exists();

        return new JsonResponse($details);
    }

    public function users(Request $request): JsonResponse
    {
        $this->admin($request);
        $q = trim((string) $request->query('q', ''));
        $query = DB::table('users')->orderBy('username')->limit(20);
        if ($q !== '') {
            $like = '%' . addcslashes($q, '%_\\') . '%';
            $query->where(static function ($w) use ($like, $q): void {
                $w->where('username', 'like', $like)->orWhere('email', 'like', $like)
                    ->orWhere('name_first', 'like', $like)->orWhere('name_last', 'like', $like);
                if (ctype_digit($q)) {
                    $w->orWhere('id', (int) $q);
                }
            });
        }

        return new JsonResponse($query->get(['id', 'username', 'email', 'name_first', 'name_last', 'root_admin'])->map(static fn ($u) => [
            'id' => (int) $u->id,
            'username' => (string) $u->username,
            'email' => (string) $u->email,
            'name' => trim($u->name_first . ' ' . $u->name_last),
            'admin' => (bool) $u->root_admin,
        ])->all());
    }

    public function index(Request $request): JsonResponse
    {
        $this->admin($request);
        $servers = ProxmoxServers::make();
        $rows = DB::table(ProxmoxServers::TABLE)->orderByDesc('id')->limit(500)->get();
        $out = [];
        foreach ($rows as $r) {
            if ($r->status === 'provisioning') {
                $r = $servers->advance($r);
            }
            $out[] = $servers->out($r, true);
        }

        return new JsonResponse(['servers' => $out, 'web' => $servers->pve()->webUrl()]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->admin($request);
        $d = $request->validate([
            'mode' => 'required|in:clone,link,node',
            'kind' => 'required|in:vps,dedicated',
            'name' => 'required|string|min:1|max:80',
            'description' => 'nullable|string|max:255',
            'owner' => 'required|integer|exists:users,id',
            'node' => ['required', 'string', 'regex:/^[A-Za-z0-9][A-Za-z0-9.-]{0,62}$/'],
            // clone
            'template' => 'required_if:mode,clone|nullable|integer|min:100|max:999999999',
            'vmid' => 'required_if:mode,link|nullable|integer|min:100|max:999999999',
            'virt' => 'nullable|in:qemu,lxc',
            'cores' => 'required_if:mode,clone|nullable|integer|min:1|max:512',
            'memory' => 'required_if:mode,clone|nullable|integer|min:128|max:4194304',
            'disk' => 'required_if:mode,clone|nullable|integer|min:1|max:65536',
            'bandwidth' => 'nullable|integer|min:0|max:1000000000',
            'hostname' => ['nullable', 'string', 'max:63', 'regex:/^[A-Za-z0-9][A-Za-z0-9.-]*$/'],
            'username' => ['nullable', 'string', 'max:32', 'regex:/^[a-z_][a-z0-9_-]*$/'],
            'password' => 'nullable|string|min:8|max:128',
            'sshkeys' => 'nullable|string|max:16000',
            'storage' => ['nullable', 'string', 'max:64', 'regex:/^[A-Za-z0-9._-]+$/'],
            'bridge' => ['nullable', 'string', 'max:32', 'regex:/^[A-Za-z0-9._-]+$/'],
            'ip' => 'nullable|string|max:64',
            'cidr' => 'nullable|integer|min:1|max:32',
            'gateway' => 'nullable|ip',
            'ip6' => 'nullable|string|max:120',
            'start' => 'nullable|boolean',
        ]);

        $ip = trim((string) ($d['ip'] ?? ''));
        if ($ip !== '' && strtolower($ip) !== 'dhcp' && ! filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
            return $this->fail('The IPv4 address is not valid (or use "dhcp").');
        }
        $d['ip'] = strtolower($ip) === 'dhcp' ? 'dhcp' : $ip;
        $ip6 = trim((string) ($d['ip6'] ?? ''));
        if ($ip6 !== '' && ! in_array(strtolower($ip6), ['auto', 'dhcp'], true) && ! preg_match('#^[0-9a-f:]+/\d{1,3}(\s+via\s+[0-9a-f:]+)?$#i', $ip6)) {
            return $this->fail('IPv6: use auto, dhcp or 2001:db8::10/64 via 2001:db8::1.');
        }
        $d['ip6'] = $ip6;
        if (($d['sshkeys'] ?? '') !== '') {
            foreach (preg_split('/\r?\n/', trim((string) $d['sshkeys'])) ?: [] as $line) {
                if (trim($line) !== '' && ! preg_match('/^(ssh-(rsa|ed25519|dss)|ecdsa-sha2-\S+|sk-\S+)\s+[A-Za-z0-9+\/=]+/', trim($line))) {
                    return $this->fail('Every SSH key line must be a public key (ssh-ed25519 AAAA..., ssh-rsa AAAA...).');
                }
            }
        }

        $generated = null;
        if ($d['mode'] === 'clone' && ($d['password'] ?? '') === '') {
            $generated = Str::password(18, true, true, false);
            $d['password'] = $generated;
        }
        if ($d['mode'] === 'node' && DB::table(ProxmoxServers::TABLE)->where('node', $d['node'])->where('virt', 'node')->exists()) {
            return $this->fail('This node is already given to a user as a dedicated server.');
        }

        try {
            $servers = ProxmoxServers::make();
            $row = $servers->create($d, (int) $request->user()->id);
        } catch (ProxmoxException $e) {
            return $this->fail($e->getMessage());
        }

        return new JsonResponse([
            'server' => $servers->out($row, true),
            // shown once to the administrator (the owner can look it up on the server page)
            'password' => $d['mode'] === 'clone' ? (string) $d['password'] : null,
            'generated' => $generated !== null,
        ], 201);
    }

    public function action(Request $request, int $id, string $action): JsonResponse
    {
        $this->admin($request);
        $servers = ProxmoxServers::make();
        $r = $servers->findId($id);
        abort_if($r === null, 404, 'Server not found.');
        $admin = (int) $request->user()->id;

        try {
            switch ($action) {
                case 'suspend':
                    $servers->suspend($r, $admin);
                    break;
                case 'unsuspend':
                    $servers->unsuspend($r, $admin);
                    break;
                case 'retry':
                    abort_unless($r->status === 'failed', 422, 'Only a failed setup can be retried.');
                    $servers->retry($r, $admin);
                    break;
                case 'delete':
                    $servers->remove($r, $request->boolean('destroy'));

                    return new JsonResponse(['deleted' => true]);
                default:
                    abort(404);
            }
        } catch (ProxmoxException $e) {
            return $this->fail($e->getMessage());
        }

        return new JsonResponse($servers->out($servers->findId($id), true));
    }
}
