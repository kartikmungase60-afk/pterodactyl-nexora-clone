<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:bb1de2a706
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Pterodactyl\Contracts\Users\CompletesLogins;
use Pterodactyl\Nexora\Demo;
use Pterodactyl\Exceptions\DisplayException;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\User;

/**
 * Demo account (Admin → Users → Demo Account).
 *   GET  /nexora/api/admin/demo          settings, accounts and servers to pick from (admins)
 *   POST /nexora/api/admin/demo          save (admins)
 *   POST /nexora/api/admin/demo/account  create a dedicated demo account (admins)
 *   POST /nexora/api/admin/demo/reset    reset now (admins)
 *   GET  /nexora/api/demo/status         next reset time, resets when due (demo account)
 *   POST /auth/demo                      "Try the demo" on the sign in page (guests)
 */
class DemoController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $this->admin($request);

        return new JsonResponse($this->payload());
    }

    public function save(Request $request): JsonResponse
    {
        $this->admin($request);
        $abilities = array_keys(Demo::ABILITIES);
        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'servers' => ['array', 'max:20'],
            // Deleted servers are dropped below instead of failing the whole save.
            'servers.*' => ['integer', 'min:1'],
            'allow' => ['array'],
            'allow.*' => ['boolean'],
            'interval' => ['required', 'integer', 'min:1', 'max:1440'],
            'restart' => ['boolean'],
            'hide_ips' => ['sometimes', 'boolean'],
            'label' => ['nullable', 'string', 'max:60'],
            'text' => ['nullable', 'string', 'max:160'],
            'editor' => ['sometimes', 'boolean'],
            'editor_mode' => ['sometimes', 'string', 'in:sandbox,shared'],
            'vps' => ['sometimes', 'boolean'],
            'vps_name' => ['nullable', 'string', 'max:60'],
            'vps_kind' => ['sometimes', 'string', 'in:vps,dedicated'],
        ]);
        $data['servers'] = Demo::existingServers((array) ($data['servers'] ?? []));
        $data['allow'] = array_intersect_key((array) ($data['allow'] ?? []), array_flip($abilities));

        $userId = isset($data['user_id']) ? (int) $data['user_id'] : null;
        if ($userId !== null) {
            if ((bool) DB::table('users')->where('id', $userId)->value('root_admin')) {
                throw ValidationException::withMessages(['user_id' => 'An administrator can not be the demo account. Pick or create a normal account.']);
            }
            if ($userId === (int) $request->user()->id) {
                throw ValidationException::withMessages(['user_id' => 'You can not use your own account as the demo account.']);
            }
            $owned = DB::table('servers')->whereIn('id', $data['servers'] ?? [])->where('owner_id', $userId)->pluck('name')->all();
            if ($owned !== []) {
                throw ValidationException::withMessages(['servers' => 'The demo account owns ' . implode(', ', $owned) . '. Preview servers must belong to another account (the demo account only gets subuser access).']);
            }
        }
        if (! empty($data['enabled'])) {
            if ($userId === null) {
                throw ValidationException::withMessages(['user_id' => 'Pick the demo account first.']);
            }
            if (empty($data['servers'])) {
                throw ValidationException::withMessages(['servers' => 'Pick at least one preview server.']);
            }
        }

        Demo::save($data);

        return new JsonResponse($this->payload());
    }

    public function createAccount(Request $request): JsonResponse
    {
        $this->admin($request);
        $user = Demo::createAccount();

        return new JsonResponse(['id' => (int) $user->id, 'username' => $user->username, 'email' => $user->email, 'name' => trim($user->name_first . ' ' . $user->name_last)]);
    }

    public function reset(Request $request): JsonResponse
    {
        $this->admin($request);
        if (! Demo::enabled()) {
            throw new DisplayException('The demo account is switched off.');
        }
        Demo::reset();

        return new JsonResponse($this->payload());
    }

    /** 1.8.22: switch the demo on or off without opening the settings. */
    public function toggle(Request $request): JsonResponse
    {
        $this->admin($request);
        $on = $request->boolean('enabled');
        $c = Demo::config();
        if ($on && ($c['user_id'] === null || $c['servers'] === [])) {
            throw new DisplayException('Set up the demo first: pick the demo account and at least one preview server, then save.');
        }
        Demo::save(['enabled' => $on] + $c);

        return new JsonResponse($this->payload());
    }

    /** 1.8.22: start the visitor statistics from zero. */
    public function clearStats(Request $request): JsonResponse
    {
        $this->admin($request);
        \Pterodactyl\Nexora\DemoStats::clear();

        return new JsonResponse($this->payload());
    }

    public function status(Request $request): JsonResponse
    {
        abort_unless(Demo::isDemoAccount($request->user()) && Demo::enabled(), 404);
        $reset = Demo::resetIfDue();

        return new JsonResponse(['reset' => $reset, 'resetAt' => (Demo::nextReset() > time() ? Demo::nextReset() : time() + 10) * 1000]);
    }

    public function login(Request $request, CompletesLogins $logins): JsonResponse
    {
        if (! Demo::enabled()) {
            throw new DisplayException('The demo is not available right now.');
        }
        $user = User::query()->find(Demo::config()['user_id']);
        if (! $user || $user->root_admin) {
            throw new DisplayException('The demo is not available right now.');
        }

        Demo::resetIfDue();
        // 1.8.22: visitor statistics (Admin → Users → Demo Account).
        \Pterodactyl\Nexora\DemoStats::record($request->ip());
        \Pterodactyl\Nexora\DemoStats::touch();
        // Password and two-factor are skipped on purpose: this account only exists for the demo.
        $logins->establish($user);

        return new JsonResponse(['data' => ['complete' => true, 'intended' => Demo::homePath()]]);
    }

    private function admin(Request $request): void
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Administrators only.');
    }

    /** @return array<string, mixed> */
    private function payload(): array
    {
        $config = Demo::config();

        $users = DB::table('users')->where('root_admin', false)
            ->orderByRaw('username = ? desc', ['demo'])->orderBy('username')->limit(500)
            ->get(['id', 'username', 'email', 'name_first', 'name_last'])
            ->map(fn ($u): array => ['id' => (int) $u->id, 'username' => $u->username, 'email' => $u->email, 'name' => trim($u->name_first . ' ' . $u->name_last)])
            ->all();
        // The current demo account is always in the list.
        if ($config['user_id'] !== null && ! in_array($config['user_id'], array_column($users, 'id'), true)) {
            $u = DB::table('users')->where('id', $config['user_id'])->first(['id', 'username', 'email', 'name_first', 'name_last']);
            if ($u) {
                array_unshift($users, ['id' => (int) $u->id, 'username' => $u->username, 'email' => $u->email, 'name' => trim($u->name_first . ' ' . $u->name_last)]);
            }
        }

        $servers = DB::table('servers')
            ->leftJoin('users', 'users.id', '=', 'servers.owner_id')
            ->orderBy('servers.name')->limit(500)
            ->get(['servers.id', 'servers.uuidShort', 'servers.name', 'servers.owner_id', 'users.username'])
            ->map(fn ($s): array => ['id' => (int) $s->id, 'identifier' => $s->uuidShort, 'name' => $s->name, 'owner_id' => (int) $s->owner_id, 'owner' => (string) ($s->username ?? '')])
            ->all();

        return [
            'config' => $config,
            'users' => $users,
            'servers' => $servers,
            'permissions' => Demo::permissions(),
            'last_reset' => Demo::lastReset() ?: null,
            'next_reset' => Demo::enabled() ? Demo::nextReset() : null,
            'stats' => \Pterodactyl\Nexora\DemoStats::summary(),
        ];
    }
}
