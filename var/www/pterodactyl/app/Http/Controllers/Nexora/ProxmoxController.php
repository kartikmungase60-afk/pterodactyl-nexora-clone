<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:6c46be8fde
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\DemoVps;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\ProxmoxException;
use Pterodactyl\Nexora\ProxmoxServers;
use Throwable;

/**
 * Proxmox VPS & Dedicated - the owner's side (/?vps=<id>). Owners and administrators only.
 * The Proxmox API token is never sent to the browser: every call goes through here.
 *
 *   GET  /nexora/api/proxmox/servers                    my machines (?type=all: every machine, admins)
 *   GET  /nexora/api/proxmox/servers/{id}               details (moves a running setup forward)
 *   GET  /nexora/api/proxmox/servers/{id}/status        live CPU, memory, network, uptime
 *   GET  /nexora/api/proxmox/servers/{id}/rrd           history: ?timeframe=hour|day|week|month|year
 *   POST /nexora/api/proxmox/servers/{id}/power         start | shutdown | reboot | stop | reset
 *   GET  /nexora/api/proxmox/servers/{id}/credentials   login (user name + password)
 *   POST /nexora/api/proxmox/servers/{id}/password      new password
 *   POST /nexora/api/proxmox/servers/{id}/rename        new display name
 *   GET  /nexora/api/proxmox/servers/{id}/snapshots     + POST (create), POST {name}/rollback, POST {name}/delete
 *   GET  /nexora/api/proxmox/servers/{id}/templates     operating systems for a reinstall
 *   POST /nexora/api/proxmox/servers/{id}/reinstall     wipe and install again
 *   GET  /nexora/api/proxmox/servers/{id}/activity      what happened to the machine
 *
 * 1.59.0: the id "demovps0" is the Demo VPS of the demo account (DemoVps) - a simulation in the visitor's
 * session that never reaches Proxmox. It also works while the Proxmox addon itself is off.
 */
class ProxmoxController extends Controller
{
    public function __construct(private NexoraSettings $settings) {}

    private function enabled(): void
    {
        abort_unless($this->settings->bool('proxmox_enabled'), 404, 'The Proxmox addon is turned off.');
    }

    private function fail(string $message, int $status = 422): JsonResponse
    {
        return new JsonResponse(['errors' => [['code' => 'ProxmoxException', 'status' => (string) $status, 'detail' => $message]], 'message' => $message], $status);
    }

    /**
     * The Demo VPS: only for the demo account (and administrators previewing it). The callback answers with
     * data, or with a message string for a refused action (shown like a Proxmox error).
     */
    private function demo(Request $request, callable $answer): JsonResponse
    {
        abort_unless(DemoVps::allowed($request->user()), 404, 'Server not found.');
        $result = $answer();

        return is_string($result) ? $this->fail($result) : new JsonResponse($result);
    }

    /** The machine, when the user owns it (or is an administrator). */
    private function resolve(Request $request, string $id, bool $ready = false): object
    {
        $this->enabled();
        $servers = ProxmoxServers::make();
        $r = $servers->find($id);
        $user = $request->user();
        abort_if($r === null || ! ($user->root_admin || (int) $r->owner_id === (int) $user->id), 404, 'Server not found.');
        if ($ready) {
            abort_if($r->status === 'suspended', 403, 'This server is suspended. Please contact support.');
            abort_if($r->status === 'provisioning', 409, 'The server is still being set up.');
            abort_if($r->status === 'failed', 409, 'The setup of this server failed. Please contact support.');
        }

        return $r;
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $demo = DemoVps::active($user) ? [DemoVps::out(true)] : [];
        if (! $this->settings->bool('proxmox_enabled') && $demo !== []) {
            return new JsonResponse(['servers' => $demo, 'admin' => false, 'type' => 'mine']);
        }
        $this->enabled();
        $all = $user->root_admin && $request->query('type') === 'all';
        $query = DB::table(ProxmoxServers::TABLE)->orderBy('name');
        if (! $all) {
            $query->where('owner_id', $user->id);
        }
        $rows = $query->limit(300)->get();
        $servers = ProxmoxServers::make();

        // One call for the live state of every guest and node (instead of one per card).
        $live = [];
        if ($rows->isNotEmpty()) {
            try {
                foreach ((array) $servers->pve()->get('/cluster/resources') as $res) {
                    if (! is_array($res)) {
                        continue;
                    }
                    $key = ($res['type'] ?? '') === 'node' ? 'node:' . ($res['node'] ?? '') : (($res['type'] ?? '') . ':' . ($res['vmid'] ?? ''));
                    $live[$key] = [
                        'state' => ($res['status'] ?? '') === 'running' || ($res['status'] ?? '') === 'online' ? 'running' : 'stopped',
                        'cpu' => round((float) ($res['cpu'] ?? 0) * 100, 1),
                        'memory' => (int) ($res['mem'] ?? 0),
                        'memoryMax' => (int) ($res['maxmem'] ?? 0),
                        'uptime' => (int) ($res['uptime'] ?? 0),
                    ];
                }
            } catch (Throwable) {
                $live = [];
            }
        }

        $out = [];
        foreach ($rows as $r) {
            if ($r->status === 'provisioning') {
                $r = $servers->advance($r);
            }
            $item = $servers->out($r, $all);
            $key = $r->virt === 'node' ? 'node:' . $r->node : $r->virt . ':' . $r->vmid;
            $item['live'] = $r->status === 'active' ? ($live[$key] ?? null) : null;
            if ($item['ip'] === '' || $item['ip'] === 'dhcp') {
                $item['ip'] = $r->status === 'active' ? $servers->agentIp($r) : '';
            }
            $out[] = $item;
        }

        return new JsonResponse(['servers' => $all ? $out : array_merge($demo, $out), 'admin' => (bool) $user->root_admin, 'type' => $all ? 'all' : 'mine']);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        if (DemoVps::is($id)) {
            return $this->demo($request, fn () => DemoVps::out());
        }
        $r = $this->resolve($request, $id);
        $servers = ProxmoxServers::make();
        $r = $servers->advance($r);
        $out = $servers->out($r, (bool) $request->user()->root_admin);
        if (($out['ip'] === '' || $out['ip'] === 'dhcp') && $r->status === 'active') {
            $out['ip'] = $servers->agentIp($r);
        }
        if ($request->user()->root_admin) {
            $out['web'] = $servers->pve()->webUrl();
        }

        return new JsonResponse($out);
    }

    public function status(Request $request, string $id): JsonResponse
    {
        if (DemoVps::is($id)) {
            return $this->demo($request, fn () => DemoVps::status());
        }
        $r = $this->resolve($request, $id);
        if ($r->status !== 'active') {
            return new JsonResponse(['state' => $r->status === 'suspended' ? 'suspended' : 'unavailable', 'time' => time()]);
        }
        try {
            return new JsonResponse(ProxmoxServers::make()->status($r));
        } catch (ProxmoxException $e) {
            return $this->fail($e->getMessage(), 502);
        }
    }

    public function rrd(Request $request, string $id): JsonResponse
    {
        if (DemoVps::is($id)) {
            return $this->demo($request, fn () => DemoVps::rrd((string) $request->query('timeframe', 'hour')));
        }
        $r = $this->resolve($request, $id, true);
        try {
            return new JsonResponse(ProxmoxServers::make()->rrd($r, (string) $request->query('timeframe', 'hour')));
        } catch (ProxmoxException $e) {
            return $this->fail($e->getMessage(), 502);
        }
    }

    public function power(Request $request, string $id): JsonResponse
    {
        if (DemoVps::is($id)) {
            return $this->demo($request, fn () => DemoVps::power((string) $request->input('action', '')) ?? ['ok' => true]);
        }
        $r = $this->resolve($request, $id, true);
        $servers = ProxmoxServers::make();
        abort_unless($servers->features($r)['power'] || $request->user()->root_admin, 403, 'Power actions are turned off.');
        $action = (string) $request->input('action', '');
        try {
            $servers->power($r, $action);
        } catch (ProxmoxException $e) {
            return $this->fail($e->getMessage());
        }
        $servers->log((int) $r->id, (int) $request->user()->id, 'server:power.' . preg_replace('/[^a-z]/', '', $action));

        return new JsonResponse(['ok' => true]);
    }

    public function credentials(Request $request, string $id): JsonResponse
    {
        if (DemoVps::is($id)) {
            return $this->demo($request, fn () => DemoVps::credentials());
        }
        $r = $this->resolve($request, $id, true);
        $servers = ProxmoxServers::make();
        $p = $servers->pending($r);
        $ip = (string) ($r->ip ?? '');
        if ($ip === '' || $ip === 'dhcp') {
            $ip = $servers->agentIp($r);
        }
        $servers->log((int) $r->id, (int) $request->user()->id, 'server:credentials', 'Login details viewed');

        return new JsonResponse([
            'username' => (string) $r->username,
            'password' => (string) ($p['password'] ?? ''),
            'ip' => $ip,
            'ssh' => $ip !== '' ? 'ssh ' . $r->username . '@' . $ip : '',
            'windows' => $r->os === 'windows',
        ]);
    }

    public function password(Request $request, string $id): JsonResponse
    {
        if (DemoVps::is($id)) {
            $d = $request->validate(['password' => 'required|string|min:8|max:128']);
            if (! preg_match('/[A-Za-z]/', $d['password']) || ! preg_match('/\d/', $d['password'])) {
                return $this->fail('Use letters and numbers in the password.');
            }

            return $this->demo($request, function () use ($d) {
                DemoVps::password($d['password']);

                return ['ok' => true, 'how' => 'agent'];
            });
        }
        $r = $this->resolve($request, $id, true);
        $servers = ProxmoxServers::make();
        abort_unless($servers->features($r)['password'], 403, 'Changing the password is turned off for this server.');
        $d = $request->validate(['password' => 'required|string|min:8|max:128']);
        if (! preg_match('/[A-Za-z]/', $d['password']) || ! preg_match('/\d/', $d['password'])) {
            return $this->fail('Use letters and numbers in the password.');
        }
        try {
            $how = $servers->setPassword($r, $d['password']);
        } catch (ProxmoxException $e) {
            return $this->fail($e->getMessage());
        }
        $servers->log((int) $r->id, (int) $request->user()->id, 'server:password', $how === 'agent' ? 'Changed by the guest agent' : 'Changed with cloud-init');

        return new JsonResponse(['ok' => true, 'how' => $how]);
    }

    public function rename(Request $request, string $id): JsonResponse
    {
        if (DemoVps::is($id)) {
            $d = $request->validate(['name' => 'required|string|min:1|max:80', 'description' => 'nullable|string|max:255']);

            return $this->demo($request, function () use ($d) {
                DemoVps::rename(trim($d['name']), trim((string) ($d['description'] ?? '')));

                return ['ok' => true];
            });
        }
        $r = $this->resolve($request, $id);
        $d = $request->validate(['name' => 'required|string|min:1|max:80', 'description' => 'nullable|string|max:255']);
        DB::table(ProxmoxServers::TABLE)->where('id', $r->id)->update([
            'name' => trim($d['name']),
            'description' => ($desc = trim((string) ($d['description'] ?? ''))) !== '' ? $desc : null,
            'updated_at' => now(),
        ]);
        ProxmoxServers::make()->log((int) $r->id, (int) $request->user()->id, 'server:rename', trim($d['name']));

        return new JsonResponse(['ok' => true]);
    }

    public function snapshots(Request $request, string $id): JsonResponse
    {
        if (DemoVps::is($id)) {
            return $this->demo($request, fn () => DemoVps::snapshots());
        }
        $r = $this->resolve($request, $id, true);
        $servers = ProxmoxServers::make();
        abort_unless($servers->features($r)['snapshots'], 403, 'Snapshots are not available for this server.');
        try {
            return new JsonResponse(['snapshots' => $servers->snapshots($r), 'limit' => $servers->features($r)['snapshotLimit']]);
        } catch (ProxmoxException $e) {
            return $this->fail($e->getMessage(), 502);
        }
    }

    public function createSnapshot(Request $request, string $id): JsonResponse
    {
        if (DemoVps::is($id)) {
            $d = $request->validate([
                'name' => ['required', 'string', 'min:2', 'max:40', 'regex:/^[A-Za-z][A-Za-z0-9_-]*$/'],
                'description' => 'nullable|string|max:200',
            ]);

            return $this->demo($request, fn () => DemoVps::createSnapshot($d['name'], (string) ($d['description'] ?? '')) ?? ['ok' => true, 'done' => true]);
        }
        $r = $this->resolve($request, $id, true);
        $servers = ProxmoxServers::make();
        $features = $servers->features($r);
        abort_unless($features['snapshots'], 403, 'Snapshots are not available for this server.');
        $d = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:40', 'regex:/^[A-Za-z][A-Za-z0-9_-]*$/'],
            'description' => 'nullable|string|max:200',
        ]);
        try {
            if (count($servers->snapshots($r)) >= $features['snapshotLimit']) {
                return $this->fail('You can keep ' . $features['snapshotLimit'] . ' snapshot(s). Delete one first.');
            }
            $done = $servers->snapshot($r, $d['name'], (string) ($d['description'] ?? ''));
        } catch (ProxmoxException $e) {
            return $this->fail($e->getMessage());
        }
        $servers->log((int) $r->id, (int) $request->user()->id, 'server:snapshot.create', $d['name']);

        return new JsonResponse(['ok' => true, 'done' => $done]);
    }

    public function snapshotAction(Request $request, string $id, string $name, string $action): JsonResponse
    {
        if (DemoVps::is($id)) {
            return $this->demo($request, fn () => DemoVps::snapshotAction($name, $action) ?? ['ok' => true, 'done' => true]);
        }
        $r = $this->resolve($request, $id, true);
        $servers = ProxmoxServers::make();
        abort_unless($servers->features($r)['snapshots'], 403, 'Snapshots are not available for this server.');
        abort_unless(preg_match('/^[A-Za-z][A-Za-z0-9_-]{1,39}$/', $name) === 1, 404);
        try {
            $done = $action === 'rollback' ? $servers->rollback($r, $name) : $servers->deleteSnapshot($r, $name);
        } catch (ProxmoxException $e) {
            return $this->fail($e->getMessage());
        }
        $servers->log((int) $r->id, (int) $request->user()->id, 'server:snapshot.' . $action, $name);

        return new JsonResponse(['ok' => true, 'done' => $done]);
    }

    public function templates(Request $request, string $id): JsonResponse
    {
        if (DemoVps::is($id)) {
            return $this->demo($request, fn () => DemoVps::templates());
        }
        $r = $this->resolve($request, $id, true);
        $servers = ProxmoxServers::make();
        abort_unless($servers->features($r)['reinstall'], 403, 'Reinstalling is turned off for this server.');
        try {
            return new JsonResponse(['templates' => $servers->reinstallTemplates($r), 'current' => (int) $r->template_vmid]);
        } catch (ProxmoxException $e) {
            return $this->fail($e->getMessage(), 502);
        }
    }

    public function reinstall(Request $request, string $id): JsonResponse
    {
        if (DemoVps::is($id)) {
            $d = $request->validate(['template' => 'required|integer|min:100', 'password' => 'required|string|min:8|max:128', 'confirm' => 'required|string']);

            return $this->demo($request, function () use ($d) {
                $error = DemoVps::reinstall((int) $d['template'], $d['confirm']);
                if ($error !== null) {
                    return $error;
                }
                DemoVps::password($d['password']);

                return DemoVps::out();
            });
        }
        $r = $this->resolve($request, $id, true);
        $servers = ProxmoxServers::make();
        abort_unless($servers->features($r)['reinstall'], 403, 'Reinstalling is turned off for this server.');
        $d = $request->validate([
            'template' => 'required|integer|min:100',
            'password' => 'required|string|min:8|max:128',
            'sshkeys' => 'nullable|string|max:16000',
            'confirm' => 'required|string',
        ]);
        if (trim(mb_strtolower($d['confirm'])) !== mb_strtolower(trim((string) $r->hostname !== '' ? (string) $r->hostname : (string) $r->name))) {
            return $this->fail('Type the host name of the server to confirm.');
        }
        try {
            $servers->reinstall($r, (int) $d['template'], $d['password'], (string) ($d['sshkeys'] ?? ''), (int) $request->user()->id);
        } catch (ProxmoxException $e) {
            return $this->fail($e->getMessage());
        }

        return new JsonResponse($servers->out($servers->findId((int) $r->id), (bool) $request->user()->root_admin));
    }

    public function activity(Request $request, string $id): JsonResponse
    {
        if (DemoVps::is($id)) {
            return $this->demo($request, fn () => DemoVps::activity());
        }
        $r = $this->resolve($request, $id);

        return new JsonResponse(ProxmoxServers::make()->activity((int) $r->id));
    }
}
