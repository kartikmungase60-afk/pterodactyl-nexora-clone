<?php
/* nxw:NXW-DF8D8908298B */

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d9257f30e1
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * 1.8.39 Billing Module -> Plan Wizard: a whole price list for a game in one click.
 *
 * The templates below describe how a game uses the hardware (RAM steps, CPU and disk per GB, players per GB) and
 * what the market pays for it. The Theme Editor builds the plans from them live (names, resources, charm prices
 * for every billing period, add-ons, profit per plan) and sends the final list to PlanWizardController, which checks
 * every value like a normal plan save and creates the category and the plans in one go.
 */
final class PlanWizard
{
    /**
     * Rough exchange rates from EUR, only to start the prices in the panel's currency. The admin sees every price
     * before anything is created and can change the price per GB.
     */
    public const array RATES = [
        'EUR' => 1, 'USD' => 1.08, 'GBP' => 0.85, 'CHF' => 0.95, 'PLN' => 4.3, 'CZK' => 25, 'HUF' => 395, 'RON' => 5, 'BGN' => 1.96,
        'SEK' => 11.5, 'NOK' => 11.7, 'DKK' => 7.46, 'CAD' => 1.5, 'AUD' => 1.65, 'NZD' => 1.8, 'BRL' => 6, 'TRY' => 37, 'INR' => 92,
        'RSD' => 117, 'BAM' => 1.96, 'MKD' => 61.5,
    ];

    /** How each tier is described, from the smallest to the biggest. */
    private const array ROLES = [
        'For you and a few friends',
        'Small community servers',
        'Growing communities with plugins',
        'Busy servers and bigger worlds',
        'Large communities and modpacks',
        'Networks and heavy modpacks',
        'Huge networks, no limits',
        'Flagship power for the biggest servers',
    ];

    /** @return array<string, array<string, mixed>> */
    public static function templates(): array
    {
        $classic = ['Starter', 'Basic', 'Plus', 'Pro', 'Elite', 'Ultimate', 'Titan', 'Legend'];

        $all = [
            'minecraft' => [
                'name' => 'Minecraft: Java Edition', 'short' => 'Minecraft', 'icon' => 'cube', 'accent' => '#22c55e', 'logo' => 'minecraft',
                'egg' => ['/paper/i', '/purpur/i', '/spigot|bukkit/i', '/vanilla/i', '/minecraft/i'],
                'software' => ['/paper/i', '/purpur/i', '/vanilla/i', '/forge/i', '/fabric/i', '/neoforge/i', '/spigot/i', '/quilt/i', '/sponge/i'],
                'category' => ['name' => 'Minecraft Hosting', 'tagline' => 'Paper, Purpur, Forge, Fabric and modpacks', 'description' => 'Fast Minecraft servers with one-click plugins and mods, instant setup and full file access.'],
                'ram' => [2, 3, 4, 6, 8, 10, 12, 16, 24, 32], 'tiers' => 5,
                'cpu' => [100, 25, 600], 'disk' => [8, 15, 250], 'players' => [8, 'players'],
                'price' => [0.75, 1.05, 1.6, 2.49],
                'names' => ['themed' => ['Wood', 'Stone', 'Iron', 'Gold', 'Diamond', 'Emerald', 'Netherite', 'Beacon', 'Dragon', 'Ender'], 'classic' => $classic],
                'features' => ['Up to {players} players', 'Paper, Purpur, Forge, Fabric', 'One-click plugins and mods', '{backups} backups, {databases} MySQL', 'Full SFTP and file access'],
                'roles' => ['Survival with friends', 'Small SMP servers', 'SMP with plugins', 'Popular servers', 'Big modpacks', 'Networks and minigames', 'Huge networks', 'Flagship networks', 'Massive networks', 'No limits'],
            ],
            'modded' => [
                'name' => 'Minecraft Modpacks', 'short' => 'Modpack', 'icon' => 'cubes', 'accent' => '#a855f7', 'logo' => 'minecraft',
                'egg' => ['/forge/i', '/fabric/i', '/neoforge/i', '/modpack|curse|ftb/i', '/minecraft/i'],
                'software' => ['/forge/i', '/neoforge/i', '/fabric/i', '/quilt/i', '/modpack|curse|ftb/i'],
                'category' => ['name' => 'Modded Minecraft', 'tagline' => 'CurseForge, FTB and custom modpacks', 'description' => 'Modpack servers with the memory and CPU heavy packs need.'],
                'ram' => [4, 6, 8, 10, 12, 16, 20, 24, 32], 'tiers' => 4,
                'cpu' => [150, 30, 800], 'disk' => [8, 30, 300], 'players' => [3, 'players'],
                'price' => [0.7, 0.95, 1.45, 4.49],
                'names' => ['themed' => ['Apprentice', 'Engineer', 'Technician', 'Architect', 'Industrialist', 'Overlord', 'Creator', 'Ascended', 'Omniscient'], 'classic' => $classic],
                'features' => ['Light to huge modpacks', 'Up to {players} players', 'Forge, NeoForge, Fabric', '{backups} backups', 'Full SFTP and file access'],
                'roles' => ['Light modpacks', 'Medium modpacks', 'Large modpacks', 'Expert packs', 'Heavy packs with friends', 'Kitchen sink packs', 'Communities on heavy packs', 'Huge modded communities', 'No limits'],
            ],
            'bedrock' => [
                'name' => 'Minecraft: Bedrock Edition', 'short' => 'Bedrock', 'icon' => 'mobile-screen', 'accent' => '#16a34a', 'logo' => 'minecraft',
                'egg' => ['/bedrock/i', '/pocketmine|nukkit/i'],
                'category' => ['name' => 'Minecraft Bedrock', 'tagline' => 'Console, phone and Windows players', 'description' => 'Bedrock servers for Xbox, PlayStation, Switch, phones and Windows.'],
                'ram' => [1, 2, 3, 4, 6, 8], 'tiers' => 4,
                'cpu' => [100, 25, 300], 'disk' => [6, 8, 60], 'players' => [12, 'players'],
                'price' => [0.9, 1.25, 1.9, 1.99],
                'names' => ['themed' => ['Pebble', 'Cobble', 'Brick', 'Quartz', 'Obsidian', 'Bedrock'], 'classic' => $classic],
                'features' => ['Up to {players} players', 'Cross-play: console, phone, PC', 'Add-ons and behaviour packs', '{backups} backups'],
            ],
            'fivem' => [
                'name' => 'FiveM (GTA V Roleplay)', 'short' => 'FiveM', 'icon' => 'car-side', 'accent' => '#f97316', 'logo' => 'fivem',
                'egg' => ['/fivem|fxserver|cfx/i'],
                'category' => ['name' => 'FiveM Hosting', 'tagline' => 'GTA V roleplay servers with txAdmin', 'description' => 'FiveM servers with txAdmin, MySQL and the CPU power roleplay scripts need.'],
                'ram' => [4, 6, 8, 12, 16, 24, 32], 'tiers' => 4,
                'cpu' => [150, 40, 800], 'disk' => [6, 30, 250], 'players' => [8, 'slots'],
                'price' => [0.85, 1.2, 1.85, 5.49],
                'names' => ['themed' => ['Street', 'Hustler', 'Gang', 'Cartel', 'Kingpin', 'Empire', 'Los Santos'], 'classic' => $classic],
                'features' => ['Up to {players} slots*', 'txAdmin ready', '{databases} MySQL databases', 'ESX, QBCore, vRP frameworks', '{backups} backups'],
                'env' => ['MAX_PLAYERS' => '{players}', 'SV_MAXCLIENTS' => '{players}'],
                'players_cap' => 2048,
                'note' => '* More than 48 slots need a Cfx.re Element Club subscription of the server owner.',
                'roles' => ['Test and development', 'Small roleplay', 'Roleplay communities', 'Busy roleplay', 'Big roleplay cities', 'Serious RP networks', 'The biggest cities'],
            ],
            'redm' => [
                'name' => 'RedM (Red Dead Roleplay)', 'short' => 'RedM', 'icon' => 'horse', 'accent' => '#dc2626', 'logo' => 'redm',
                'egg' => ['/redm/i', '/fivem|fxserver|cfx/i'],
                'category' => ['name' => 'RedM Hosting', 'tagline' => 'Red Dead Redemption 2 roleplay', 'description' => 'RedM servers for western roleplay with txAdmin and MySQL.'],
                'ram' => [4, 6, 8, 12, 16, 24], 'tiers' => 4,
                'cpu' => [150, 40, 800], 'disk' => [6, 30, 200], 'players' => [8, 'slots'],
                'price' => [0.85, 1.2, 1.85, 5.49],
                'names' => ['themed' => ['Drifter', 'Outlaw', 'Ranger', 'Sheriff', 'Gunslinger', 'Legend'], 'classic' => $classic],
                'features' => ['Up to {players} slots', 'txAdmin ready', '{databases} MySQL databases', 'VORP and RSG frameworks', '{backups} backups'],
                'env' => ['MAX_PLAYERS' => '{players}', 'SV_MAXCLIENTS' => '{players}'],
            ],
            'rust' => [
                'name' => 'Rust', 'short' => 'Rust', 'icon' => 'radiation', 'accent' => '#ce422b', 'logo' => 'rust',
                'egg' => ['/rust/i'],
                'category' => ['name' => 'Rust Hosting', 'tagline' => 'Vanilla, modded and Oxide / Carbon', 'description' => 'Rust servers with the RAM big maps need, automatic wipes and Oxide / Carbon plugins.'],
                'ram' => [8, 10, 12, 16, 20, 24, 32], 'tiers' => 4,
                'cpu' => [200, 25, 800], 'disk' => [3, 30, 150], 'players' => [9, 'players'],
                'price' => [0.6, 0.85, 1.25, 7.49],
                'names' => ['themed' => ['Scrap', 'Wood', 'Stone', 'Metal', 'HQM', 'Armored', 'Bradley'], 'classic' => $classic],
                'features' => ['Up to {players} players', 'Oxide and Carbon plugins', 'Automatic wipes', 'Map size up to {mapsize}', '{backups} backups'],
                'env' => ['MAX_PLAYERS' => '{players}'],
                'extra' => ['mapsize' => [8 => '3000', 12 => '3500', 16 => '4250', 24 => '4500', 32 => '6000']],
            ],
            'ark' => [
                'name' => 'ARK: Survival', 'short' => 'ARK', 'icon' => 'dragon', 'accent' => '#0ea5e9', 'logo' => 'ark',
                'egg' => ['/ark/i'],
                'category' => ['name' => 'ARK Hosting', 'tagline' => 'Survive with your tribe', 'description' => 'ARK servers with room for mods and big tribes.'],
                'ram' => [8, 12, 16, 20, 24, 32], 'tiers' => 4,
                'cpu' => [200, 25, 800], 'disk' => [5, 50, 250], 'players' => [3, 'players'],
                'price' => [0.6, 0.85, 1.25, 7.49],
                'names' => ['themed' => ['Dodo', 'Raptor', 'Argentavis', 'Rex', 'Giganotosaurus', 'Titan'], 'classic' => $classic],
                'features' => ['Up to {players} players', 'Steam Workshop mods', '{backups} backups', 'Full file access'],
                'env' => ['MAX_PLAYERS' => '{players}'],
            ],
            'palworld' => [
                'name' => 'Palworld', 'short' => 'Palworld', 'icon' => 'paw', 'accent' => '#38bdf8', 'logo' => 'palworld',
                'egg' => ['/palworld/i'],
                'category' => ['name' => 'Palworld Hosting', 'tagline' => 'Catch, build and survive together', 'description' => 'Palworld dedicated servers with the memory long sessions need.'],
                'ram' => [8, 12, 16, 20, 24, 32], 'tiers' => 4,
                'cpu' => [200, 25, 800], 'disk' => [3, 30, 120], 'players' => [1.2, 'players'],
                'price' => [0.55, 0.8, 1.2, 6.49],
                'names' => ['themed' => ['Lamball', 'Foxparks', 'Cattiva', 'Anubis', 'Jetragon', 'Frostallion'], 'classic' => $classic],
                'features' => ['Up to {players} players', 'Long sessions without lag', '{backups} backups', 'Full file access'],
                'env' => ['MAX_PLAYERS' => '{players}'],
                'players_cap' => 32,
            ],
            'valheim' => [
                'name' => 'Valheim', 'short' => 'Valheim', 'icon' => 'shield-halved', 'accent' => '#eab308', 'logo' => 'valheim',
                'egg' => ['/valheim/i'],
                'category' => ['name' => 'Valheim Hosting', 'tagline' => 'Viking survival with BepInEx mods', 'description' => 'Valheim servers with mod support and backups of your world.'],
                'ram' => [2, 4, 6, 8, 12], 'tiers' => 3,
                'cpu' => [150, 25, 400], 'disk' => [5, 15, 60], 'players' => [3, 'players'],
                'price' => [0.9, 1.25, 1.85, 3.49],
                'names' => ['themed' => ['Thrall', 'Karl', 'Jarl', 'Huscarl', 'Einherjar'], 'classic' => $classic],
                'features' => ['Up to {players} players', 'BepInEx mods', '{backups} world backups', 'Full file access'],
            ],
            'zomboid' => [
                'name' => 'Project Zomboid', 'short' => 'Zomboid', 'icon' => 'biohazard', 'accent' => '#84cc16', 'logo' => 'zomboid',
                'egg' => ['/zomboid/i'],
                'category' => ['name' => 'Project Zomboid Hosting', 'tagline' => 'Survive the apocalypse together', 'description' => 'Project Zomboid servers with Steam Workshop mods.'],
                'ram' => [4, 6, 8, 12, 16], 'tiers' => 4,
                'cpu' => [150, 25, 500], 'disk' => [4, 15, 80], 'players' => [4, 'players'],
                'price' => [0.8, 1.1, 1.65, 3.99],
                'names' => ['themed' => ['Survivor', 'Scavenger', 'Fortifier', 'Warlord', 'Last Stand'], 'classic' => $classic],
                'features' => ['Up to {players} players', 'Steam Workshop mods', '{backups} backups'],
            ],
            'terraria' => [
                'name' => 'Terraria', 'short' => 'Terraria', 'icon' => 'tree', 'accent' => '#65a30d', 'logo' => 'terraria',
                'egg' => ['/terraria|tshock|tmodloader/i'],
                'category' => ['name' => 'Terraria Hosting', 'tagline' => 'Vanilla, TShock and tModLoader', 'description' => 'Terraria servers for vanilla, TShock and modded worlds.'],
                'ram' => [1, 2, 3, 4, 6], 'tiers' => 4,
                'cpu' => [100, 25, 300], 'disk' => [5, 5, 30], 'players' => [8, 'players'],
                'price' => [0.9, 1.3, 1.95, 1.99],
                'names' => ['themed' => ['Copper', 'Silver', 'Gold', 'Hallowed', 'Chlorophyte', 'Luminite'], 'classic' => $classic],
                'features' => ['Up to {players} players', 'TShock and tModLoader', '{backups} world backups'],
            ],
            'cs2' => [
                'name' => 'Counter-Strike 2', 'short' => 'CS2', 'icon' => 'crosshairs', 'accent' => '#f59e0b', 'logo' => 'cs2',
                'egg' => ['/counter.?strike|cs2|csgo/i'],
                'category' => ['name' => 'CS2 Servers', 'tagline' => 'Competitive, retake, surf and more', 'description' => 'Counter-Strike 2 servers with 128 tick and plugin support.'],
                'ram' => [2, 3, 4, 6, 8], 'tiers' => 3,
                'cpu' => [150, 50, 500], 'disk' => [12, 40, 100], 'players' => [6, 'slots'],
                'price' => [1.1, 1.6, 2.4, 3.49],
                'names' => ['themed' => ['Silver', 'Gold Nova', 'Master Guardian', 'Legendary Eagle', 'Global Elite'], 'classic' => $classic],
                'features' => ['Up to {players} slots', 'Metamod and CounterStrikeSharp', 'Workshop maps', '{backups} backups'],
                'env' => ['MAX_PLAYERS' => '{players}'],
                'players_cap' => 64,
            ],
            'gmod' => [
                'name' => "Garry's Mod", 'short' => 'GMod', 'icon' => 'wrench', 'accent' => '#3b82f6', 'logo' => 'gmod',
                'egg' => ['/garry|gmod/i'],
                'category' => ['name' => "Garry's Mod Hosting", 'tagline' => 'DarkRP, TTT, Sandbox and more', 'description' => "Garry's Mod servers for DarkRP, TTT and every gamemode."],
                'ram' => [2, 3, 4, 6, 8], 'tiers' => 4,
                'cpu' => [150, 50, 500], 'disk' => [8, 20, 80], 'players' => [12, 'slots'],
                'price' => [0.95, 1.35, 2.05, 2.99],
                'names' => ['themed' => ['Prop', 'Physgun', 'Toolgun', 'Wiremod', 'Admin'], 'classic' => $classic],
                'features' => ['Up to {players} slots', 'DarkRP, TTT, Sandbox', 'Workshop collections', '{databases} MySQL'],
                'env' => ['MAX_PLAYERS' => '{players}'],
                'players_cap' => 128,
            ],
            'discord' => [
                'name' => 'Discord Bots', 'short' => 'Bot', 'icon' => 'robot', 'accent' => '#5865f2', 'logo' => 'discord',
                'egg' => ['/node|discord.?js/i', '/python|discord.?py/i', '/bot/i'],
                'software' => ['/node/i', '/python/i', '/java/i', '/go\b|golang/i', '/bun/i'],
                'category' => ['name' => 'Discord Bot Hosting', 'tagline' => 'Node.js, Python and more, online 24/7', 'description' => 'Keep your bots online around the clock with Node.js, Python and more.'],
                'ram' => [0.5, 1, 2, 3, 4], 'tiers' => 4,
                'cpu' => [50, 50, 200], 'disk' => [4, 2, 20], 'players' => [0, 'bots'],
                'price' => [1.4, 2.0, 3.0, 0.99],
                'names' => ['themed' => ['Byte', 'Kilobyte', 'Megabyte', 'Gigabyte', 'Terabyte'], 'classic' => $classic],
                'features' => ['Online 24/7', 'Node.js, Python, Java', '{databases} databases', 'Auto restart on crash'],
                'roles' => ['Small personal bots', 'Bots for a few servers', 'Popular bots', 'Big public bots', 'Large sharded bots'],
            ],
            // 1.8.40 Storage Hosting: the steps are the disk in GB (RAM stays tiny), priced per GB of disk.
            'storage' => [
                'name' => 'Storage Boxes', 'short' => 'Storage', 'icon' => 'box-archive', 'accent' => '#38bdf8', 'logo' => 'storage', 'unit' => 'disk',
                'egg' => ['/nexora storage/i', '/storage/i', '/sftp/i', '/backup/i'],
                'software' => [],
                'category' => ['name' => 'Storage Hosting', 'tagline' => 'SFTP storage for backups, media and archives', 'description' => 'Safe space for backups, worlds, mod archives and media. Upload in the browser or connect any SFTP program.'],
                'ram' => [50, 100, 250, 500, 1000, 2000, 5000], 'tiers' => 4,
                'cpu' => [50, 0, 50], 'disk' => [1, 10, 10000], 'players' => [0, 'GB'],
                'price' => [0.025, 0.035, 0.05, 1.49],
                'names' => ['themed' => ['Box', 'Locker', 'Vault', 'Bunker', 'Warehouse', 'Silo', 'Fortress'], 'classic' => $classic],
                'features' => ['{disk} SFTP storage', 'Drag & drop web uploader', 'Share links for any file', 'FileZilla, WinSCP, rclone ready', 'Reachable 24/7'],
                'roles' => ['Backups of a few servers', 'Worlds and modpack archives', 'Media and big backups', 'Teams and networks', 'Archives and offsite copies', 'Huge archives', 'Data hoarders'],
                'note' => 'Storage plans sell disk: check that your nodes have the free space (Admin → Nodes → disk).',
            ],
        ];

        // Real logos for the game tiles: the bundled Minecraft / FiveM logos, brand marks, else the game's Steam logo.
        foreach ($all as $key => &$t) {
            $t['img'] = self::IMAGES[$key] ?? (isset(self::STEAM[$key]) ? 'https://cdn.cloudflare.steamstatic.com/steam/apps/' . self::STEAM[$key] . '/logo.png' : '');
            $t['img_wide'] = ! isset(self::IMAGES[$key]) && isset(self::STEAM[$key]);
        }
        unset($t);

        return $all;
    }

    /** Logos shipped with the theme (public/nexora/games). */
    private const array IMAGES = [
        'minecraft' => '/nexora/games/minecraft.png', 'modded' => '/nexora/games/minecraft.png', 'bedrock' => '/nexora/games/minecraft.png',
        'fivem' => '/nexora/games/fivem.png', 'cs2' => '/nexora/games/counterstrike.svg', 'discord' => '/nexora/games/discord.svg',
    ];

    /** Steam app ids: their logo.png is the real wordmark of the game. */
    private const array STEAM = [
        'redm' => 1174180, 'rust' => 252490, 'ark' => 346110, 'palworld' => 1623730, 'valheim' => 892970, 'zomboid' => 108600,
        'terraria' => 105600, 'gmod' => 4000,
    ];

    /** The template whose eggs match, and the best egg for it. @return array<string, mixed> */
    public static function detect(array $eggs): array
    {
        $out = [];
        foreach (self::templates() as $key => $t) {
            $best = null;
            foreach ($t['egg'] as $rx) {
                foreach ($eggs as $e) {
                    if (@preg_match($rx, (string) $e['name']) === 1) {
                        $best = (int) $e['id'];
                        break 2;
                    }
                }
            }
            $software = [];
            foreach ($t['software'] ?? [] as $rx) {
                foreach ($eggs as $e) {
                    if (@preg_match($rx, (string) $e['name']) === 1 && ! in_array((int) $e['id'], $software, true)) {
                        $software[] = (int) $e['id'];
                    }
                }
            }
            $out[$key] = ['egg' => $best, 'software' => $software];
        }

        return $out;
    }

    /** Everything the wizard in the Theme Editor needs. @return array<string, mixed> */
    public static function data(BillingModule $bm): array
    {
        $eggs = [];
        $nodes = [];
        $categories = [];
        try {
            $nests = DB::table('nests')->pluck('name', 'id')->all();
            $vars = DB::table('egg_variables')->get(['egg_id', 'env_variable'])->groupBy('egg_id');
            foreach (DB::table('eggs')->orderBy('name')->get(['id', 'name', 'nest_id']) as $e) {
                $eggs[] = [
                    'id' => (int) $e->id, 'name' => (string) $e->name, 'nest' => (string) ($nests[$e->nest_id] ?? ''),
                    'env' => collect($vars->get($e->id, []))->pluck('env_variable')->values()->all(),
                ];
            }
            $locations = DB::table('locations')->pluck('short', 'id')->all();
            $usage = DB::table('servers')->selectRaw('node_id, SUM(memory) as m, SUM(disk) as d')->groupBy('node_id')->get()->keyBy('node_id');
            $used = $usage->map(fn ($r): int => (int) $r->m)->all();
            $usedDisk = $usage->map(fn ($r): int => (int) $r->d)->all();
            foreach (DB::table('nodes')->orderBy('name')->get(['id', 'name', 'memory', 'memory_overallocate', 'disk', 'location_id']) as $n) {
                $nodes[] = [
                    'id' => (int) $n->id, 'name' => (string) $n->name, 'memory' => (int) $n->memory, 'over' => (int) ($n->memory_overallocate ?? 0),
                    'used' => (int) ($used[$n->id] ?? 0), 'used_disk' => (int) ($usedDisk[$n->id] ?? 0), 'disk' => (int) $n->disk, 'location' => (string) ($locations[$n->location_id] ?? ''),
                ];
            }
            $categories = DB::table(BillingModule::T_CATEGORIES)->orderBy('sort')->orderBy('name')->get(['id', 'name'])
                ->map(fn ($c): array => ['id' => (int) $c->id, 'name' => (string) $c->name])->all();
        } catch (Throwable) {
            // tables of an old panel: the wizard still opens, with what it found
        }
        $currency = $bm->currency();

        return [
            'templates' => self::templates(),
            'roles' => self::ROLES,
            'detected' => self::detect($eggs),
            'eggs' => $eggs,
            'nodes' => $nodes,
            'categories' => $categories,
            'currency' => $currency,
            'rate' => self::RATES[$currency] ?? 1,
            'zero' => in_array($currency, BillingModule::ZERO_DECIMAL, true),
            'cycles' => array_map(fn (array $c): string => $c[0], BillingModule::CYCLES),
        ];
    }
}
