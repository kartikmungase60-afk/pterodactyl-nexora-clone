<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:4b15881e57
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Pterodactyl\Contracts\Servers\CreatesServers;
use Pterodactyl\Models\Objects\DeploymentObject;
use Pterodactyl\Models\Server;
use Throwable;

/**
 * The panel's server creation, with allocation pools (Admin → Nodes): the new server gets a port
 * from the pool of its egg. Everything else is the panel's own CreateServer. When the pool has no
 * free port the server is created exactly as it would have been without pools.
 *
 * Only loaded when the panel has the CreatesServers contract (Pterodactyl 2.0).
 */
final class PoolAwareServerCreator implements CreatesServers
{
    public function __construct(private CreatesServers $inner) {}

    public function create(array $input, ?DeploymentObject $deployment = null): Server
    {
        $changed = '';
        $original = [$input, $deployment];
        try {
            [$input, $deployment, $changed] = AllocationPools::adjust($input, $deployment);
        } catch (Throwable $e) {
            AllocationPools::log('skipped (' . $e->getMessage() . ')');
            [$input, $deployment] = $original;
        }

        if ($changed === 'deploy') {
            try {
                return $this->inner->create($input, $deployment);
            } catch (\Pterodactyl\Exceptions\Service\Deployment\NoViableAllocationException) {
                // Every pool port of the viable nodes is taken: deploy like before.
                AllocationPools::log('pool full for egg ' . ($input['egg_id'] ?? '?') . ', deployed outside the pool');

                return $this->inner->create($original[0], $original[1]);
            }
        }
        if ($changed !== '') {
            AllocationPools::log('egg ' . ($input['egg_id'] ?? '?') . ': ' . $changed);
        }

        return $this->inner->create($input, $deployment);
    }
}
