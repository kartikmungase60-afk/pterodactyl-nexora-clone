<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:0e84decb8d
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Nexora\Demo;
use Pterodactyl\Nexora\Subdomains;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use RuntimeException;
use Throwable;

/**
 * Subdomains addon: /server/<id>/subdomains
 *
 *   GET  /nexora/api/servers/{server}/subdomains
 *   POST /nexora/api/servers/{server}/subdomains            {name, domain}
 *   POST /nexora/api/servers/{server}/subdomains/{id}/sync
 *   POST /nexora/api/servers/{server}/subdomains/{id}/delete
 *
 * Subusers need the Network permissions: read to see, create to add, delete to remove.
 */
class SubdomainController extends Controller
{
    public function __construct(private Subdomains $subdomains) {}

    public function index(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can('allocation.read'), 403, 'You are not allowed to see the subdomains of this server.');
        $rows = DB::table(Subdomains::TABLE)->where('server_id', $model->id)->orderBy('id')->get();
        try {
            [$type, $content, $port] = $this->subdomains->target($model);
            $target = ['type' => $type, 'content' => $content, 'port' => $port, 'error' => ''];
        } catch (Throwable $e) {
            $target = ['type' => '', 'content' => '', 'port' => 0, 'error' => $e->getMessage()];
        }

        return new JsonResponse([
            'subdomains' => $rows->map(fn ($r): array => $this->subdomains->format($r))->all(),
            'domains' => $this->subdomains->domains(),
            'limit' => $this->subdomains->limit(),
            'srv' => $this->subdomains->srvFor((int) $model->egg_id),
            'target' => $target,
            'can_create' => $can('allocation.create'),
            'can_delete' => $can('allocation.delete'),
        ]);
    }

    public function check(Request $request, string $server): JsonResponse
    {
        $this->resolve($request, $server);
        $name = strtolower(trim((string) $request->query('name', '')));
        $domain = strtolower(trim((string) $request->query('domain', '')));
        $why = $this->subdomains->invalidName($name);
        if ($why === null && ! in_array($domain, $this->subdomains->domains(), true)) {
            $why = 'This domain is not available.';
        }
        if ($why === null && DB::table(Subdomains::TABLE)->where('name', $name)->where('domain', $domain)->exists()) {
            $why = 'Already taken.';
        }

        return new JsonResponse(['available' => $why === null, 'reason' => $why ?? '']);
    }

    public function store(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can('allocation.create'), 403, 'You are not allowed to add subdomains to this server.');
        if (Demo::isDemoAccount($request->user())) {
            return $this->fail('The demo account can not create subdomains.', 403);
        }
        $data = $request->validate([
            'name' => ['required', 'string', 'max:32'],
            'domain' => ['required', 'string', 'max:190'],
        ]);
        try {
            $row = $this->subdomains->create($model, strtolower(trim($data['name'])), strtolower(trim($data['domain'])));
        } catch (RuntimeException $e) {
            return $this->fail($e->getMessage());
        } catch (Throwable $e) {
            report($e);

            return $this->fail('Cloudflare could not be reached. Please try again in a moment.', 502);
        }

        return new JsonResponse(['subdomain' => $this->subdomains->format($row)]);
    }

    public function sync(Request $request, string $server, int $id): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can('allocation.create'), 403, 'You are not allowed to change the subdomains of this server.');
        $row = $this->row($model, $id);
        try {
            $row = $this->subdomains->sync($row, $model);
        } catch (RuntimeException $e) {
            return $this->fail($e->getMessage());
        } catch (Throwable $e) {
            report($e);

            return $this->fail('Cloudflare could not be reached. Please try again in a moment.', 502);
        }

        return new JsonResponse(['subdomain' => $this->subdomains->format($row)]);
    }

    public function delete(Request $request, string $server, int $id): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can('allocation.delete'), 403, 'You are not allowed to remove subdomains of this server.');
        if (Demo::isDemoAccount($request->user())) {
            return $this->fail('The demo account can not remove subdomains.', 403);
        }
        $this->subdomains->delete($this->row($model, $id));

        return new JsonResponse(['deleted' => true]);
    }

    /** Theme Editor → Addons → Subdomains → Test connection (admins), with the values typed in the editor. */
    public function test(Request $request): JsonResponse
    {
        abort_unless((bool) $request->user()?->root_admin, 403);
        $result = $this->subdomains->with([
            'subdomains_cf_client_secret' => (string) $request->input('subdomains_cf_client_secret', ''),
            'subdomains_domains' => (string) $request->input('subdomains_domains', ''),
        ])->test();

        return new JsonResponse($result, $result['ok'] ? 200 : 422);
    }

    private function row(Server $server, int $id): object
    {
        $row = DB::table(Subdomains::TABLE)->where('id', $id)->where('server_id', $server->id)->first();
        abort_if($row === null, 404, 'Subdomain not found.');

        return $row;
    }

    /** @return array{0: Server, 1: callable(string): bool} */
    private function resolve(Request $request, string $identifier): array
    {
        /** @var User $user */
        $user = $request->user();
        /** @var Server|null $server */
        $server = Server::query()->where('uuidShort', $identifier)->orWhere('uuid', $identifier)->first();
        abort_if($server === null, 404, 'Server not found.');
        // 1.79.0: access first. Before, the "addon not enabled" / "server is suspended" answers came before the access
        // check, so anyone signed in could find out which servers exist and their state from the error message.
        abort_unless($user->root_admin || (int) $server->owner_id === (int) $user->id || DashboardController::permissionsFor((int) $user->id, (int) $server->id) !== null, 404, 'Server not found.');
        abort_unless($this->subdomains->enabledFor((int) $server->egg_id), 404, 'Subdomains are not enabled for this server.');
        $status = \Pterodactyl\Nexora\ServerStatus::of($server);
        abort_if($status === 'suspended' && ! $user->root_admin, 409, 'The server is suspended.');

        if ($user->root_admin || (int) $server->owner_id === (int) $user->id) {
            return [$server, static fn (string $p): bool => true];
        }
        $permissions = DashboardController::permissionsFor((int) $user->id, (int) $server->id);
        abort_if($permissions === null, 404, 'Server not found.');

        return [$server, static fn (string $p): bool => in_array('*', $permissions, true) || in_array($p, $permissions, true)];
    }

    private function fail(string $message, int $status = 422): JsonResponse
    {
        return new JsonResponse(['errors' => [['code' => 'SubdomainException', 'status' => (string) $status, 'detail' => $message]], 'message' => $message], $status);
    }
}
