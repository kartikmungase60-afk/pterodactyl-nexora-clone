<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:bedbc077b5
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Throwable;

/**
 * Backend of the Nexora dashboard (/): the servers the user can open, the user's
 * own folders, and the details of one server. Live resource usage is not loaded here;
 * the cards ask the panel's client API for it, like the original server list.
 */
class DashboardController extends Controller
{
    private const int MAX_FOLDERS = 50;

    private const int MAX_SERVERS = 1000;

    public function __construct(private NexoraSettings $settings) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $all = $user->root_admin && $request->query('type') === 'all';

        $servers = $this->servers($user, $all);
        $showImages = $this->settings->bool('card_images');
        $eggs = $this->eggNames();

        $byId = [];
        $list = [];
        // Free Servers addon: renew timer / suspension countdown on the cards.
        $free = $this->freeRows($servers->pluck('id')->all());
        // 1.8.21: admins see the owner of every card (one query for all of them).
        $ownerNames = [];
        $reasons = \Pterodactyl\Nexora\AdminBulk::reasons($servers->filter(fn ($s): bool => \Pterodactyl\Nexora\ServerStatus::of($s) === 'suspended')->pluck('id')->map(fn ($v): int => (int) $v)->values()->all());
        if ($user->root_admin) {
            try {
                $ownerNames = DB::table('users')->whereIn('id', $servers->pluck('owner_id')->unique()->all())->pluck('username', 'id')->all();
            } catch (Throwable) {
                $ownerNames = [];
            }
        }
        // 1.8.30: quick start / stop on the cards (Layout -> Server Cards (more)): who may press it, one query for all.
        $quickPower = $this->settings->bool('card_power');
        $subPerms = [];
        $rolePerms = null;
        if ($quickPower && ! $user->root_admin) {
            try {
                foreach (DB::table('subusers')->where('user_id', $user->id)->get(['server_id', 'permissions']) as $row) {
                    $p = is_array($row->permissions) ? $row->permissions : json_decode((string) $row->permissions, true);
                    $subPerms[(int) $row->server_id] = is_array($p) ? $p : [];
                }
            } catch (Throwable) {
                $subPerms = [];
            }
            $rolePerms = \Pterodactyl\Nexora\Roles::serverPermissionsForId((int) $user->id) ?? [];
        }
        $canPower = static function (Server $server, string $permission) use ($user, $subPerms, $rolePerms): bool {
            if ($user->root_admin || (int) $server->owner_id === (int) $user->id) {
                return true;
            }
            $perms = array_merge($subPerms[(int) $server->id] ?? [], $rolePerms ?? []);

            return in_array('*', $perms, true) || in_array($permission, $perms, true);
        };
        foreach ($servers as $server) {
            $byId[$server->id] = $server->uuidShort;
            $list[] = [
                'id' => $server->uuidShort,
                'uuid' => $server->uuid,
                'name' => $server->name,
                'description' => (string) ($server->description ?? ''),
                'status' => \Pterodactyl\Nexora\ServerStatus::of($server) ?: null,
                'address' => $this->address($server),
                'limits' => [
                    'memory' => (int) $server->memory,
                    'disk' => (int) $server->disk,
                    'cpu' => (int) $server->cpu,
                ],
                ...$this->look($server, $eggs, $showImages),
                'location' => $this->location($server),
                'owner' => (int) $server->owner_id === (int) $user->id,
                // Admins get the panel's numeric id, for the "Admin" button (Admin → Servers → edit).
                'admin_id' => $user->root_admin ? (int) $server->id : null,
                'admin_node' => $user->root_admin ? (int) $server->node_id : null,
                'suspend_reason' => $reasons[$server->id] ?? null,
                'admin_owner' => $user->root_admin ? ['id' => (int) $server->owner_id, 'username' => (string) ($ownerNames[$server->owner_id] ?? '')] : null,
                'free' => isset($free[$server->id]) ? $this->freeServers()->info($free[$server->id]) : null,
                // 1.8.30: for "Newest / Oldest first" and the quick start / stop button.
                'created' => $server->created_at !== null ? (int) strtotime((string) $server->created_at) : 0,
                'power' => $quickPower ? ['start' => $canPower($server, 'control.start'), 'stop' => $canPower($server, 'control.stop')] : null,
            ];
        }

        return new JsonResponse([
            'servers' => $list,
            'folders' => $this->folders($user, $byId),
            'admin' => (bool) $user->root_admin,
            'type' => $all ? 'all' : 'mine',
        ]);
    }

    /**
     * 1.8.30 (speed): live state and usage of many server cards at once: GET /nexora/api/stats?ids=a1b2c3d4,e5f6a7b8
     * One request per node to Wings (shared for a few seconds between all users, see LiveStats), instead of one
     * request to the panel and one to Wings for every card. Cards missing in the answer (a node that is down, an
     * older Wings) ask the panel's own client API as before.
     */
    public function stats(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $ids = array_values(array_unique(array_filter(
            explode(',', (string) $request->query('ids', '')),
            static fn (string $v): bool => (bool) preg_match('/^[A-Za-z0-9-]{8,36}$/', $v)
        )));
        $ids = array_slice($ids, 0, 200);
        if ($ids === []) {
            return new JsonResponse(['stats' => (object) []]);
        }
        $query = $user->root_admin ? Server::query() : $user->accessibleServers();
        $servers = $query->where(static function ($q) use ($ids): void {
            $q->whereIn('servers.uuidShort', $ids)->orWhereIn('servers.uuid', $ids);
        })->with('node')->get();
        $live = \Pterodactyl\Nexora\LiveStats::many($servers);
        $out = [];
        foreach ($servers as $server) {
            if (isset($live[$server->uuid])) {
                $out[$server->uuidShort] = $live[$server->uuid];
            }
        }

        return new JsonResponse(['stats' => (object) $out], 200, ['Cache-Control' => 'no-store']);
    }

    public function createFolder(Request $request): JsonResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'min:1', 'max:48']] + self::STYLE_RULES);
        $userId = (int) $request->user()->id;

        $count = DB::table('nexora_server_folders')->where('user_id', $userId)->count();
        abort_if($count >= self::MAX_FOLDERS, 422, 'You can have at most ' . self::MAX_FOLDERS . ' folders.');

        $id = DB::table('nexora_server_folders')->insertGetId([
            'user_id' => $userId,
            'name' => trim($data['name']),
            'sort' => $count,
            'created_at' => now(),
            'updated_at' => now(),
        ] + $this->styleColumns($data));

        return new JsonResponse(['id' => $id, 'name' => trim($data['name']), 'color' => $data['color'] ?? '', 'icon' => $data['icon'] ?? '', 'servers' => []], 201);
    }

    public function renameFolder(Request $request, int $folder): JsonResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'min:1', 'max:48']] + self::STYLE_RULES);

        $updated = DB::table('nexora_server_folders')
            ->where('id', $folder)->where('user_id', $request->user()->id)
            ->update(['name' => trim($data['name']), 'updated_at' => now()] + $this->styleColumns($data));
        abort_if($updated === 0 && ! $this->ownsFolder($request, $folder), 404, 'Folder not found.');

        return new JsonResponse(['id' => $folder, 'name' => trim($data['name']), 'color' => $data['color'] ?? '', 'icon' => $data['icon'] ?? '']);
    }

    public function deleteFolder(Request $request, int $folder): JsonResponse
    {
        abort_unless($this->ownsFolder($request, $folder), 404, 'Folder not found.');

        DB::transaction(function () use ($request, $folder): void {
            DB::table('nexora_server_folder_items')->where('folder_id', $folder)->where('user_id', $request->user()->id)->delete();
            DB::table('nexora_server_folders')->where('id', $folder)->delete();
        });

        return new JsonResponse(['deleted' => true]);
    }

    /** Puts a server into a folder, or takes it out of its folder when folder is null. */
    public function move(Request $request): JsonResponse
    {
        $data = $request->validate([
            'server' => ['required', 'string', 'max:64'],
            'folder' => ['nullable', 'integer'],
        ]);

        /** @var User $user */
        $user = $request->user();
        $server = $this->findServer($user, $data['server']);
        abort_if($server === null, 404, 'Server not found.');

        DB::table('nexora_server_folder_items')->where('user_id', $user->id)->where('server_id', $server->id)->delete();

        if (! empty($data['folder'])) {
            abort_unless($this->ownsFolder($request, (int) $data['folder']), 404, 'Folder not found.');
            DB::table('nexora_server_folder_items')->insert([
                'user_id' => $user->id,
                'folder_id' => (int) $data['folder'],
                'server_id' => $server->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        return new JsonResponse(['moved' => true]);
    }

    /**
     * One server, for the server sidebar and the Overview page: details the client API
     * does not return in one call (node and egg name, egg image) and the user's permissions.
     */
    public function server(Request $request, string $server): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        /** @var Server|null $model */
        $model = Server::query()->where('uuidShort', $server)->orWhere('uuid', $server)->first();
        abort_if($model === null, 404, 'Server not found.');

        $owner = (int) $model->owner_id === (int) $user->id;
        $permissions = ($owner || $user->root_admin) ? ['*'] : $this->subuserPermissions((int) $user->id, (int) $model->id);
        abort_if($permissions === null, 404, 'Server not found.');

        $relation = static function (Server $s, string $name, string $attribute): string {
            try {
                return (string) ($s->{$name}?->{$attribute} ?? '');
            } catch (Throwable) {
                return '';
            }
        };

        return new JsonResponse([
            'id' => $model->uuidShort,
            'uuid' => $model->uuid,
            'name' => $model->name,
            'description' => (string) ($model->description ?? ''),
            'status' => \Pterodactyl\Nexora\ServerStatus::of($model) ?: null,
            'address' => $this->address($model),
            'node' => $relation($model, 'node', 'name'),
            'node_id' => (int) $model->node_id,
            // SFTP Alias of the node (Admin → Nodes → Settings): the address shown for SFTP, '' = use the panel's.
            'sftp_alias' => \Pterodactyl\Nexora\NodeSftp::alias((int) $model->node_id),
            'location' => $this->location($model),
            'egg' => $relation($model, 'egg', 'name'),
            ...($look = $this->look($model, $this->eggNames(), true)),
            'docker_image' => (string) ($model->image ?? ''),
            'limits' => [
                'memory' => (int) $model->memory,
                'swap' => (int) ($model->swap ?? 0),
                'disk' => (int) $model->disk,
                'cpu' => (int) $model->cpu,
            ],
            'feature_limits' => [
                'databases' => (int) ($model->database_limit ?? 0),
                'allocations' => (int) ($model->allocation_limit ?? 0),
                'backups' => (int) ($model->backup_limit ?? 0),
            ],
            'permissions' => $permissions,
            'owner' => $owner,
            // 1.8.21: only for root administrators: what the admin bar on the server pages needs.
            'admin' => $user->root_admin ? $this->adminInfo($model, $user) : null,
            // 1.8.22: why the server is suspended (written by the admin), for the owner and its subusers.
            'suspension' => \Pterodactyl\Nexora\ServerStatus::of($model) === 'suspended' ? (\Pterodactyl\Nexora\AdminBulk::suspension((int) $model->id) ?? ['reason' => '', 'at' => null]) : null,
            // Nexora plugin installer: enabled for this egg and the user may at least read files.
            'plugins' => $this->settings->pluginsFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('file.read', $permissions, true)),
            'players' => $this->settings->playersFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('file.read', $permissions, true)),
            'properties' => $this->settings->propertiesFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('file.read', $permissions, true)),
            'mods' => $this->settings->modsFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('file.read', $permissions, true)),
            'map' => $this->settings->mapFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('file.read', $permissions, true)),
            'software' => $this->settings->softwareFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('file.read', $permissions, true)),
            // Worlds addon (Minecraft maps from CurseForge).
            'world' => $this->settings->worldFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('file.read', $permissions, true)),
            // Recycle Bin addon: the Files page moves deleted files to the bin; the Recycle Bin page lists them.
            'recycle' => $this->settings->recycleFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('file.read', $permissions, true)),
            'recycle_days' => $this->settings->recycleDays(),
            // 1.8.40 Storage Hosting: what the Storage page offers (null: a normal game server).
            'storage_page' => $this->settings->storageFor((int) $model->egg_id) ? $this->settings->storageOptions() : null,
            // 1.8.29 Server Watchdog (crash / freeze restarts, uptime, Discord) and its Public Status Page.
            'watchdog' => \Pterodactyl\Nexora\Watchdog::watches((int) $model->egg_id),
            'status_page' => \Pterodactyl\Nexora\Watchdog::statusFor((int) $model->egg_id),
            // 1.8.29 Log Doctor: which game rules apply in the console (minecraft, fivem, rust or '' = general).
            'log_game' => \Pterodactyl\Nexora\LogDoctor::gameOf((string) ($look['kind']['id'] ?? '')),
            // Egg Switcher addon: this server may be switched to another egg.
            'eggswitch' => $this->settings->eggSwitchFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('startup.read', $permissions, true) || in_array('startup.update', $permissions, true)),
            // Server Transfer addon: copy files from another host over SFTP.
            'transfer' => $this->settings->transferFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('file.read', $permissions, true)),
            'hytale' => $this->settings->hytaleFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('file.read', $permissions, true)),
            // Rust Mods addon (uMod plugins, framework).
            'rust' => $this->settings->rustFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('file.read', $permissions, true)),
            // Rust Wipes addon (wipe now, wipe schedules).
            'rust_wipes' => $this->settings->rustWipesFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('file.read', $permissions, true)),
            // Rust Players addon (players, inventories, moderation through the NexoraBridge plugin).
            'rust_players' => $this->settings->rustPlayersFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('control.console', $permissions, true)),
            // DayZ Mods addon (Steam Workshop mods in the egg variables).
            'dayz' => $this->settings->dayzFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('startup.read', $permissions, true) || in_array('startup.update', $permissions, true)),
            'fivem' => $this->settings->fivemFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('file.update', $permissions, true)),
            // Subdomains addon (Cloudflare): play.example.com for this server.
            'subdomains' => \Pterodactyl\Nexora\Subdomains::make()->enabledFor((int) $model->egg_id)
                && (in_array('*', $permissions, true) || in_array('allocation.read', $permissions, true)),
            'hostname' => $this->hostname($model),
            // Databases page: "Connect to FiveM" (writes mysql_connection_string into server.cfg).
            'fivem_db' => $this->settings->get('db_fivem', '1') !== '0' && $this->isFivem($model, (string) ($look['kind']['id'] ?? '')),
            // Free Servers addon: renew timer next to the power buttons.
            'free' => $this->freeInfo($user, $model),
        ]);
    }

    private function isFivem(Server $server, string $kind): bool
    {
        $eggs = array_values(array_filter(array_map('intval', explode(',', $this->settings->get('db_fivem_eggs')))));

        return $eggs !== [] ? in_array((int) $server->egg_id, $eggs, true) : in_array($kind, ['fivem', 'redm'], true);
    }

    /** The first subdomain of the server (Subdomains addon), e.g. survival.play.example.com, '' when none. */
    private function hostname(Server $server): string
    {
        try {
            $sub = \Pterodactyl\Nexora\Subdomains::make();
            if (! $sub->enabledFor((int) $server->egg_id)) {
                return '';
            }
            $row = DB::table(\Pterodactyl\Nexora\Subdomains::TABLE)->where('server_id', $server->id)->orderBy('id')->first();

            return $row ? (string) $sub->format($row)['address'] : '';
        } catch (Throwable) {
            return '';
        }
    }

    private function freeServers(): \Pterodactyl\Nexora\FreeServers
    {
        return new \Pterodactyl\Nexora\FreeServers($this->settings);
    }

    /**
     * @param  list<int>  $ids
     * @return array<int, object> server id => free server row
     */
    private function freeRows(array $ids): array
    {
        if ($ids === [] || ! $this->settings->bool('free_servers')) {
            return [];
        }
        try {
            $out = [];
            foreach (array_chunk($ids, 500) as $chunk) {
                foreach (DB::table(\Pterodactyl\Nexora\FreeServers::TABLE)->whereIn('server_id', $chunk)->get() as $row) {
                    $out[(int) $row->server_id] = $row;
                }
            }

            return $out;
        } catch (Throwable) {
            return [];
        }
    }

    /** @return array<string, mixed>|null */
    private function freeInfo(User $user, Server $server): ?array
    {
        $row = $this->freeRows([(int) $server->id])[(int) $server->id] ?? null;
        if ($row === null) {
            return null;
        }
        $free = $this->freeServers();

        return $free->info($row, $free->canRenew($user, $server));
    }

    // ------------------------------------------------------------------ helpers

    /** @return array<int, array{0: string, 1: string}> egg id => [name, nest name] */
    private function eggNames(): array
    {
        static $eggs = null;
        if ($eggs !== null) {
            return $eggs;
        }
        $eggs = [];
        try {
            // Group text per egg: the nest name on older panels, the egg's tags on Pterodactyl 2.0 develop
            // (nests are gone there, so the `nests` table may not exist: never let that hide the eggs).
            $groups = \Pterodactyl\Nexora\EggGroups::all();
            foreach (DB::table('eggs')->get(['id', 'name']) as $egg) {
                $eggs[(int) $egg->id] = [(string) $egg->name, $groups[(int) $egg->id] ?? ''];
            }
        } catch (Throwable) {
            // unknown schema: fall back to "generic server" look
        }

        return $eggs;
    }

    /**
     * Egg background, logo and built-in look of a server.
     *
     * @param  array<int, array{0: string, 1: string}>  $eggs
     * @return array{image: string, logo: string, kind: array<string, mixed>}
     */
    private function look(Server $server, array $eggs, bool $showImages): array
    {
        [$name, $nest] = $eggs[(int) $server->egg_id] ?? ['', ''];
        $look = $this->settings->eggLook((int) $server->egg_id, $name, $nest, (string) ($server->image ?? ''));
        if (! $showImages) {
            $look['image'] = '';
        }
        // 1.8.40 Storage Hosting addon: storage boxes have no console, the card and the server pages change.
        $look['storage'] = $this->settings->storageFor((int) $server->egg_id);

        return $look;
    }

    /** @return \Illuminate\Support\Collection<int, Server> */
    private function servers(User $user, bool $all)
    {
        $query = $all ? Server::query() : $user->accessibleServers();
        $this->withAllocation($query);

        return $query->orderBy('servers.name')->limit(self::MAX_SERVERS)->get();
    }

    private function withAllocation(mixed $query): void
    {
        if (method_exists(Server::class, 'allocation')) {
            $query->with('allocation');
        }
        if (method_exists(Server::class, 'node') && method_exists(\Pterodactyl\Models\Node::class, 'location')) {
            $query->with('node.location');
        }
    }

    /**
     * The node's location, for the flag on the server card. "country" is a two letter
     * ISO code taken from the location's short code (e.g. "fi", "de-fra", "us.east").
     *
     * @return array{short: string, long: string, country: string, flag: string}
     */
    private function location(Server $server): array
    {
        $id = 0;
        try {
            $location = $server->node?->location;
            $id = (int) ($location?->id ?? 0);
            $short = (string) ($location?->short ?? '');
            $long = (string) ($location?->long ?? '');
        } catch (Throwable) {
            $short = $long = '';
        }

        // Flag: uploaded picture > flag picked in Admin → Locations > automatic from the short code ("FI", "de-fra", "GER").
        $flag = \Pterodactyl\Nexora\LocationFlags::resolve($id, $short, $long);

        return ['short' => $short, 'long' => $long, 'country' => $flag['country'], 'flag' => $flag['flag']];
    }

    private function address(Server $server): string
    {
        try {
            $allocation = $server->allocation;
            if ($allocation === null) {
                return '';
            }
            $host = $allocation->ip_alias ?: $allocation->ip;

            return $host . ':' . $allocation->port;
        } catch (Throwable) {
            return '';
        }
    }

    private function findServer(User $user, string $identifier): ?Server
    {
        $query = $user->root_admin ? Server::query() : $user->accessibleServers();

        // 1.79.0: looked up in the database. Before, every server the user can see (for an administrator: every server
        // of the panel) was loaded into memory on each server page and searched in PHP, which got slow on big panels.
        return $query->where(static function ($q) use ($identifier): void {
            $q->where('servers.uuidShort', $identifier)->orWhere('servers.uuid', $identifier);
        })->first();
    }

    /** @return list<string>|null null when the user is not a subuser of the server */
    private function subuserPermissions(int $userId, int $serverId): ?array
    {
        return self::permissionsFor($userId, $serverId);
    }

    /** @return list<string>|null subuser permissions, null when the user is not a subuser of the server */
    public static function permissionsFor(int $userId, int $serverId): ?array
    {
        try {
            $raw = DB::table('subusers')->where('user_id', $userId)->where('server_id', $serverId)->value('permissions');
        } catch (Throwable) {
            return null;
        }
        // 1.8.28: members of a role with server permissions (Admin → Roles → Servers) reach every server.
        $staff = \Pterodactyl\Nexora\Roles::serverPermissionsForId($userId);
        if ($raw === null) {
            return $staff;
        }
        $permissions = is_array($raw) ? $raw : json_decode((string) $raw, true);
        $permissions = is_array($permissions) ? array_values(array_filter($permissions, 'is_string')) : [];

        return $staff === null ? $permissions : array_values(array_unique(array_merge($permissions, $staff)));
    }

    /** Optional folder colour (#rrggbb) and Font Awesome icon name. */
    private const array STYLE_RULES = [
        'color' => ['nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
        'icon' => ['nullable', 'string', 'max:40', 'regex:/^[a-z0-9-]+$/'],
    ];

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, string|null>
     */
    private function styleColumns(array $data): array
    {
        if (! array_key_exists('color', $data) && ! array_key_exists('icon', $data)) {
            return [];
        }
        try {
            if (! \Illuminate\Support\Facades\Schema::hasColumn('nexora_server_folders', 'color')) {
                return [];
            }
        } catch (Throwable) {
            return [];
        }

        return [
            'color' => ($data['color'] ?? '') !== '' ? strtolower((string) $data['color']) : null,
            'icon' => ($data['icon'] ?? '') !== '' ? (string) $data['icon'] : null,
        ];
    }

    private function ownsFolder(Request $request, int $folder): bool
    {
        return DB::table('nexora_server_folders')->where('id', $folder)->where('user_id', $request->user()->id)->exists();
    }

    /**
     * @param  array<int, string>  $visible  server id => uuidShort, for the servers in the list
     * @return list<array{id: int, name: string, servers: list<string>}>
     */
    private function folders(User $user, array $visible): array
    {
        try {
            $query = DB::table('nexora_server_folders')->where('user_id', $user->id)->orderBy('sort')->orderBy('id');
            try {
                $folders = (clone $query)->get(['id', 'name', 'color', 'icon']);
            } catch (Throwable) {
                // Migration not run yet: no colour / icon columns.
                $folders = $query->get(['id', 'name']);
            }
            $items = DB::table('nexora_server_folder_items')->where('user_id', $user->id)->get(['folder_id', 'server_id']);
        } catch (Throwable) {
            return [];
        }

        $members = [];
        foreach ($items as $item) {
            if (isset($visible[$item->server_id])) {
                $members[$item->folder_id][] = $visible[$item->server_id];
            }
        }

        return $folders->map(fn ($f): array => [
            'id' => (int) $f->id,
            'name' => (string) $f->name,
            'color' => (string) ($f->color ?? ''),
            'icon' => (string) ($f->icon ?? ''),
            'servers' => $members[$f->id] ?? [],
        ])->all();
    }

    /**
     * 1.8.21: the admin bar of a server page (root administrators only): internal ids for the admin links,
     * the owner and the egg. Nothing here is sent to other users.
     *
     * @return array<string, mixed>
     */
    private function adminInfo(Server $model, User $viewer): array
    {
        $owner = null;
        try {
            $o = DB::table('users')->where('id', (int) $model->owner_id)->first(['id', 'username', 'email']);
            if ($o !== null) {
                $owner = ['id' => (int) $o->id, 'username' => (string) $o->username, 'email' => (string) $o->email];
            }
        } catch (Throwable) {
            // the owner is shown as unknown
        }

        return [
            'id' => (int) $model->id,
            'node_id' => (int) $model->node_id,
            'egg_id' => (int) $model->egg_id,
            'owner' => $owner,
            'own' => (int) $model->owner_id === (int) $viewer->id,
            'suspended' => \Pterodactyl\Nexora\ServerStatus::of($model) === 'suspended',
            'created' => $model->created_at ? \Carbon\CarbonImmutable::parse((string) $model->created_at)->toIso8601String() : null,
        ];
    }
}
