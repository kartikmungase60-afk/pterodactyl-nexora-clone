<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:796b3141b9
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Facade;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Pterodactyl\Models\Backup;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use ReflectionMethod;
use RuntimeException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Throwable;

/**
 * Creates and deletes panel backups on both Pterodactyl 2.0 (contracts) and 1.x (services).
 *
 * The internal class names differ between panel versions, so guessing them is fragile. Order used:
 *   1. a service class we know (1.x / early 2.0 layouts),
 *   2. the panel's own client API route, run inside the panel: exactly what the "Create backup"
 *      button does, so it works on every version that has that button (limits, locks and the
 *      activity log are handled by the panel itself),
 *   3. the old direct Wings call.
 */
final class BackupMaker
{
    /** Possible "create a backup" contracts / services, newest layout first. */
    private const array CREATORS = [
        '\\Pterodactyl\\Contracts\\Backups\\CreatesBackups',
        '\\Pterodactyl\\Contracts\\Backups\\InitiatesBackups',
        '\\Pterodactyl\\Contracts\\Backups\\StartsBackups',
        '\\Pterodactyl\\Contracts\\Backups\\MakesBackups',
        '\\Pterodactyl\\Services\\Backups\\InitiateBackupService',
        '\\Pterodactyl\\Services\\Backups\\CreateBackupService',
    ];

    private const array DELETERS = [
        '\\Pterodactyl\\Contracts\\Backups\\DeletesBackups',
        '\\Pterodactyl\\Services\\Backups\\DeleteBackupService',
    ];

    public static function create(Server $server, string $name, ?User $actor = null): Backup
    {
        foreach (self::CREATORS as $abstract) {
            if (! interface_exists($abstract) && ! class_exists($abstract)) {
                continue;
            }
            // An interface can exist without being bound in the container ("Target ... is not
            // instantiable"): that is not an error, just try the next candidate.
            $service = self::resolve($abstract);
            if ($service === null) {
                continue;
            }
            if (method_exists($service, 'setIsLocked')) {
                $service = $service->setIsLocked(false) ?? $service;
            }
            $result = self::call($service, ['handle', 'create', 'initiate', 'backup', 'make'], $server, $name);
            if ($result instanceof Backup) {
                return $result;
            }
            // The service returned nothing useful: pick up the row it just made.
            $found = Backup::query()->where('server_id', $server->id)->where('name', $name)->latest('id')->first();
            if ($found !== null) {
                return $found;
            }
        }

        // The panel's own route. A refusal with a reason (backup limit, node offline...) is final.
        $why = '';
        try {
            $made = self::createViaRoute($server, $name, $actor);
            if ($made !== null) {
                return $made;
            }
        } catch (Throwable $e) {
            if ($e->getCode() === 422 && $e instanceof RuntimeException) {
                throw $e;
            }
            $why = $e->getMessage();
        }

        return self::viaWings($server, $name, $why);
    }

    public static function delete(Backup $backup): void
    {
        foreach (self::DELETERS as $abstract) {
            if (! interface_exists($abstract) && ! class_exists($abstract)) {
                continue;
            }
            $service = self::resolve($abstract);
            if ($service === null) {
                continue;
            }
            self::call($service, ['handle', 'delete', 'destroy'], $backup);

            return;
        }

        // The panel's own delete route (also tells the node to remove the file).
        try {
            if (self::deleteViaRoute($backup)) {
                return;
            }
        } catch (Throwable $e) {
            if ($e->getCode() === 422 && $e instanceof RuntimeException) {
                throw $e;
            }
        }

        // Last resort: tell Wings, then remove the row.
        $repo = '\\Pterodactyl\\Repositories\\Wings\\DaemonBackupRepository';
        if (class_exists($repo)) {
            try {
                app($repo)->setServer($backup->server)->delete($backup);
            } catch (\Throwable) {
                // The file may already be gone on the node.
            }
        }
        $backup->delete();
    }

    /** The service from the container, or null when it can not be built (unbound interface, abstract class). */
    private static function resolve(string $abstract): ?object
    {
        if (interface_exists($abstract) && ! app()->bound($abstract)) {
            return null;
        }
        try {
            $service = app($abstract);

            return is_object($service) ? $service : null;
        } catch (\Throwable) {
            return null;
        }
    }

    /** Calls the first existing method with the given arguments. */
    private static function call(object $service, array $methods, mixed ...$args): mixed
    {
        foreach ($methods as $method) {
            if (! method_exists($service, $method)) {
                continue;
            }
            $count = (new ReflectionMethod($service, $method))->getNumberOfParameters();

            return $service->{$method}(...array_slice($args, 0, max(1, $count)));
        }

        throw new RuntimeException('Unsupported backup service: ' . $service::class);
    }

    /** Fallback when the panel has no backup service we know: row in the database + ask Wings. */
    private static function viaWings(Server $server, string $name, string $why = ''): Backup
    {
        $repo = '\\Pterodactyl\\Repositories\\Wings\\DaemonBackupRepository';
        if (! class_exists($repo)) {
            throw new RuntimeException('This panel version has no backup service the Drive addon can use.' . ($why !== '' ? ' (' . mb_substr($why, 0, 160) . ')' : ''), 0);
        }

        $backup = new Backup();
        $backup->server_id = $server->id;
        $backup->uuid = (string) Str::uuid();
        $backup->name = $name;
        $backup->ignored_files = '';
        $backup->disk = 'wings';
        $backup->is_locked = false;
        $backup->save();

        try {
            app($repo)->setServer($server)->backup($backup);
        } catch (\Throwable $e) {
            $backup->delete();
            throw $e;
        }

        return $backup;
    }

    /* ------------------------------------------------------------------ the panel's own routes */

    private static function createViaRoute(Server $server, string $name, ?User $actor): ?Backup
    {
        $response = self::dispatch('POST', '#^api/client/servers/\{[^/}]+\}/backups/?$#', [(string) $server->uuid], $server, $actor, [
            'name' => $name,
            'is_locked' => false,
        ]);
        if ($response === null) {
            return null;
        }

        $json = json_decode((string) $response->getContent(), true);
        $uuid = is_array($json) ? (string) Arr::get($json, 'attributes.uuid', '') : '';
        $backup = $uuid !== ''
            ? Backup::query()->where('server_id', $server->id)->where('uuid', $uuid)->first()
            : Backup::query()->where('server_id', $server->id)->where('name', $name)->latest('id')->first();
        if ($backup === null) {
            throw new RuntimeException('The panel accepted the backup request but no backup was found.');
        }

        return $backup;
    }

    private static function deleteViaRoute(Backup $backup): bool
    {
        $server = $backup->server;
        if (! $server instanceof Server) {
            return false;
        }

        return self::dispatch('DELETE', '#^api/client/servers/\{[^/}]+\}/backups/\{[^/}]+\}/?$#', [(string) $server->uuid, (string) $backup->uuid], $server, null) !== null;
    }

    /**
     * Runs one of the panel's client API routes inside this process, as the given user (the server
     * owner when none is given). Null when the panel has no such route. A refusal the panel explains
     * (validation, 403, backup limit...) is thrown as RuntimeException with code 422.
     *
     * @param list<string> $params values for the {placeholders} of the route, in order
     */
    private static function dispatch(string $method, string $pattern, array $params, Server $server, ?User $actor, array $data = []): ?\Symfony\Component\HttpFoundation\Response
    {
        $route = null;
        foreach (app('router')->getRoutes()->getRoutes() as $candidate) {
            if (in_array($method, $candidate->methods(), true) && preg_match($pattern, $candidate->uri()) === 1) {
                $route = $candidate;
                break;
            }
        }
        if ($route === null) {
            return null;
        }

        $actor ??= $server->user ?? User::query()->find($server->owner_id);
        if (! $actor instanceof User) {
            return null;
        }

        $uri = '/' . $route->uri();
        foreach ($params as $value) {
            $uri = (string) preg_replace('/\{[^}]+\}/', rawurlencode($value), $uri, 1);
        }
        $sub = Request::create($uri, $method, $data, [], [], ['HTTP_ACCEPT' => 'application/json']);
        $sub->setUserResolver(static fn () => $actor);

        // Everything the call touches is put back afterwards (this may run inside a web request).
        $outer = app()->bound('request') ? app('request') : null;
        $outerRoute = app()->bound(\Illuminate\Routing\Route::class) ? app(\Illuminate\Routing\Route::class) : null;
        $previous = [];
        foreach (['web', 'sanctum', 'api'] as $name) {
            try {
                $guard = auth()->guard($name);
            } catch (Throwable) {
                continue;
            }
            if (method_exists($guard, 'setUser')) {
                $previous[$name] = [$guard, method_exists($guard, 'hasUser') && $guard->hasUser() ? $guard->user() : null];
                $guard->setUser($actor);
            }
        }

        try {
            app()->instance('request', $sub);
            Facade::clearResolvedInstance('request');

            $response = app('router')->dispatchToRoute($sub);
            if ($response->getStatusCode() >= 400) {
                $body = json_decode((string) $response->getContent(), true);
                $detail = is_array($body) ? (string) Arr::get($body, 'errors.0.detail', '') : '';

                throw new RuntimeException($detail !== '' ? $detail : 'The panel did not accept the request (HTTP ' . $response->getStatusCode() . ').', 422);
            }

            return $response;
        } catch (Throwable $e) {
            $reason = self::refusal($e);
            if ($reason !== null) {
                throw new RuntimeException($reason, 422, $e);
            }
            throw $e;
        } finally {
            foreach ($previous as [$guard, $user]) {
                if ($user !== null) {
                    $guard->setUser($user);
                } elseif (method_exists($guard, 'forgetUser')) {
                    $guard->forgetUser();
                }
            }
            if ($outer !== null) {
                app()->instance('request', $outer);
            }
            if ($outerRoute !== null) {
                app()->instance(\Illuminate\Routing\Route::class, $outerRoute);
            }
            Facade::clearResolvedInstance('request');
        }
    }

    /** The reason when the panel itself said no (as opposed to our call not working at all). */
    private static function refusal(Throwable $e): ?string
    {
        if ($e instanceof ValidationException) {
            return trim(implode(' ', Arr::flatten($e->errors()))) ?: 'The panel did not accept the request.';
        }
        if ($e instanceof AuthorizationException) {
            return 'You are not allowed to do this on the panel.';
        }
        if ($e instanceof \Pterodactyl\Exceptions\DisplayException || $e instanceof HttpExceptionInterface) {
            return $e->getMessage() !== '' ? $e->getMessage() : 'The panel did not accept the request.';
        }

        return null;
    }
}
