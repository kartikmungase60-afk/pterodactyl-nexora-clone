<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:671a9a422f
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * Built-in look of every kind of server software: the logo tile (a Font Awesome glyph on a
 * gradient in the colours of that software) and the default card background.
 *
 * The tiles are original Nexora designs. With "Official Logos" on, the real logos are loaded instead:
 * Minecraft software from MCJars, games from Steam. Admins can upload any logo and background per egg
 * in Theme Editor → Eggs.
 */
final class EggKinds
{
    /**
     * id => [label, icon, brand icon?, colour from, colour to, detection pattern]
     * Order matters: the first pattern that matches the egg name / nest / image wins.
     *
     * @var array<string, array{0: string, 1: string, 2: bool, 3: string, 4: string, 5: string}>
     */
    private const KINDS = [
        'aspaper' => ['ASPaper', 'paper-plane', false, '#fb923c', '#9a3412', '/aspaper|advanced ?slime/i'],
        'purpur' => ['Purpur', 'cube', false, '#b45cf0', '#5b2196', '/purpur/i'],
        'folia' => ['Folia', 'leaf', false, '#4ade80', '#166534', '/folia/i'],
        'pufferfish' => ['Pufferfish', 'fish', false, '#fbbf24', '#b45309', '/pufferfish/i'],
        'leaves' => ['Leaves', 'leaf', false, '#86efac', '#166534', '/leaves/i'],
        'leaf' => ['Leaf', 'seedling', false, '#86efac', '#15803d', '/\bleaf\b|leafmc/i'],
        'divinemc' => ['DivineMC', 'cube', false, '#a3a3a3', '#262626', '/divine/i'],
        'canvas' => ['Canvas', 'paintbrush', false, '#a78bfa', '#1e1b4b', '/canvas/i'],
        'pluto' => ['Pluto', 'meteor', false, '#fb923c', '#44403c', '/pluto/i'],
        'paper' => ['Paper', 'paper-plane', false, '#60a5fa', '#1e3a8a', '/paper/i'],
        'spigot' => ['Spigot', 'faucet', false, '#fb923c', '#9a3412', '/spigot/i'],
        'bukkit' => ['Bukkit', 'bucket', false, '#f59e0b', '#78350f', '/bukkit/i'],
        'sponge' => ['Sponge', 'droplet', false, '#facc15', '#a16207', '/sponge/i'],
        'arclight' => ['Arclight', 'puzzle-piece', false, '#93c5fd', '#3730a3', '/arclight/i'],
        'youer' => ['Youer', 'puzzle-piece', false, '#fcd34d', '#78350f', '/youer/i'],
        'magma' => ['Magma', 'fire', false, '#fb923c', '#9a3412', '/magma/i'],
        'mohist' => ['Mohist', 'puzzle-piece', false, '#38bdf8', '#7c3aed', '/mohist|catserver|banner|ketting|hybrid/i'],
        'neoforge' => ['NeoForge', 'fire', false, '#fb923c', '#7c2d12', '/neo\s*forge/i'],
        'forge' => ['Forge', 'hammer', false, '#94a3b8', '#1e293b', '/forge|curseforge|ftb|modpack|technic|atlauncher/i'],
        'legacyfabric' => ['Legacy Fabric', 'scroll', false, '#e7dcc0', '#4c1d95', '/legacy ?fabric/i'],
        'fabric' => ['Fabric', 'scroll', false, '#e7dcc0', '#7c6a46', '/fabric/i'],
        'quilt' => ['Quilt', 'table-cells', false, '#c084fc', '#4c1d95', '/quilt/i'],
        'velocityctd' => ['Velocity-CTD', 'bolt', false, '#22d3ee', '#7c2d12', '/velocity[-_ ]?ctd/i'],
        'velocity' => ['Velocity', 'bolt', false, '#22d3ee', '#0e7490', '/velocity/i'],
        'waterfall' => ['Waterfall', 'water', false, '#38bdf8', '#1e40af', '/waterfall|travertine/i'],
        'bungeecord' => ['BungeeCord', 'network-wired', false, '#f472b6', '#9d174d', '/bungee/i'],
        'limbo' => ['Limbo', 'ghost', false, '#a5b4fc', '#312e81', '/limbo/i'],
        'bedrock' => ['Bedrock', 'mountain', false, '#a3a3a3', '#262626', '/bedrock|pocketmine|nukkit|geyser|powernukkit/i'],
        'fivem' => ['FiveM', 'car-side', false, '#fb923c', '#c2410c', '/five\s*m|fxserver|cfx|gta/i'],
        'redm' => ['RedM', 'horse', false, '#ef4444', '#7f1d1d', '/red\s*m\b|redm/i'],
        'rust' => ['Rust', 'radiation', false, '#f97316', '#7c2d12', '/\brust\b|oxide|carbon/i'],
        'gmod' => ['Garry\'s Mod', 'wrench', false, '#60a5fa', '#1d4ed8', '/garry|gmod/i'],
        'ark' => ['ARK', 'dragon', false, '#14b8a6', '#134e4a', '/\bark\b|survival evolved|ascended/i'],
        'terraria' => ['Terraria', 'tree', false, '#4ade80', '#1e3a8a', '/terraria|tshock|tmodloader/i'],
        'valheim' => ['Valheim', 'shield-halved', false, '#fcd34d', '#78350f', '/valheim/i'],
        'palworld' => ['Palworld', 'paw', false, '#38bdf8', '#0369a1', '/palworld/i'],
        'cs' => ['Counter-Strike', 'crosshairs', false, '#fbbf24', '#1f2937', '/counter|csgo|cs2|cs:?go|\bcss\b/i'],
        'tf2' => ['Team Fortress 2', 'hat-cowboy', false, '#f97316', '#7c2d12', '/team ?fortress|\btf2\b/i'],
        'l4d2' => ['Left 4 Dead 2', 'biohazard', false, '#ef4444', '#3f3f46', '/left ?4 ?dead|\bl4d2?\b/i'],
        'source' => ['Source Engine', 'gamepad', false, '#fbbf24', '#1f2937', '/source engine|srcds/i'],
        'satisfactory' => ['Satisfactory', 'industry', false, '#f59e0b', '#7c2d12', '/satisfactory/i'],
        'factorio' => ['Factorio', 'industry', false, '#f59e0b', '#44403c', '/factorio/i'],
        'sevendays' => ['7 Days to Die', 'skull', false, '#ef4444', '#3f3f46', '/7 ?days/i'],
        'dayz' => ['DayZ', 'skull', false, '#a3a3a3', '#262626', '/dayz/i'],
        'unturned' => ['Unturned', 'skull', false, '#4ade80', '#14532d', '/unturned/i'],
        'zomboid' => ['Project Zomboid', 'skull', false, '#ef4444', '#3f3f46', '/zomboid|zombie/i'],
        'vrising' => ['V Rising', 'droplet', false, '#ef4444', '#450a0a', '/v ?rising/i'],
        'enshrouded' => ['Enshrouded', 'cloud', false, '#38bdf8', '#1e3a8a', '/enshrouded/i'],
        'sotf' => ['Sons of the Forest', 'tree', false, '#4ade80', '#14532d', '/sons of the forest|\bsotf\b/i'],
        'conan' => ['Conan Exiles', 'khanda', false, '#f59e0b', '#78350f', '/conan/i'],
        'dst' => ['Don\'t Starve Together', 'campground', false, '#f59e0b', '#292524', '/don\'?t starve|\bdst\b/i'],
        'arma' => ['Arma 3', 'person-rifle', false, '#a3a3a3', '#262626', '/\barma\b/i'],
        'squad' => ['Squad', 'person-military-rifle', false, '#84cc16', '#365314', '/\bsquad\b/i'],
        'barotrauma' => ['Barotrauma', 'water', false, '#38bdf8', '#082f49', '/barotrauma/i'],
        'assetto' => ['Assetto Corsa', 'flag-checkered', false, '#ef4444', '#1f2937', '/assetto/i'],
        'ets2' => ['Euro Truck Simulator 2', 'truck', false, '#3b82f6', '#1e3a8a', '/euro ?truck|\bets2\b/i'],
        'spaceengineers' => ['Space Engineers', 'rocket', false, '#818cf8', '#1e1b4b', '/space engineers/i'],
        'starbound' => ['Starbound', 'star', false, '#818cf8', '#1e1b4b', '/starbound/i'],
        'space' => ['Space', 'rocket', false, '#818cf8', '#1e1b4b', '/empyrion|stationeers|avorion/i'],
        'vanilla' => ['Minecraft', 'cube', false, '#65a30d', '#3f2a14', '/minecraft|vanilla|mojang|\bmc\b/i'],
        'teamspeak' => ['TeamSpeak', 'teamspeak', true, '#60a5fa', '#1e3a8a', '/teamspeak|\bts3\b|\bts6\b/i'],
        'voice' => ['Voice', 'headset', false, '#60a5fa', '#1e3a8a', '/mumble|voice/i'],
        'discord' => ['Discord Bot', 'discord', true, '#818cf8', '#4338ca', '/discord|\bbot\b|redbot|jmusic|music ?bot/i'],
        'nodejs' => ['Node.js', 'node-js', true, '#4ade80', '#14532d', '/node|nodejs|javascript|\bbun\b|deno/i'],
        'python' => ['Python', 'python', true, '#60a5fa', '#a16207', '/python/i'],
        'java' => ['Java', 'java', true, '#f87171', '#1e3a8a', '/\bjava\b|jar/i'],
        'golang' => ['Go', 'golang', true, '#22d3ee', '#155e75', '/golang|\bgo\b/i'],
        'database' => ['Database', 'database', false, '#38bdf8', '#334155', '/maria|mysql|postgres|mongo|redis|database|influx|sql/i'],
        'steam' => ['Steam', 'steam', true, '#94a3b8', '#0f172a', '/steam|steamcmd/i'],
        'server' => ['Server', 'server', false, '#94a3b8', '#334155', '/$^/'],
    ];

    /**
     * The projects' own logos, as published by the MCJars catalogue (versions.mcjars.app),
     * used as the default egg logo when "Official Logos" is on. Loaded from MCJars, not
     * shipped with the theme.
     */
    private const OFFICIAL = [
        'vanilla' => 'vanilla', 'paper' => 'paper', 'purpur' => 'purpur', 'folia' => 'folia', 'pufferfish' => 'pufferfish',
        'leaf' => 'leaf', 'leaves' => 'leaves', 'divinemc' => 'divinemc', 'canvas' => 'canvas', 'pluto' => 'pluto', 'aspaper' => 'aspaper',
        'spigot' => 'spigot', 'sponge' => 'sponge', 'arclight' => 'arclight', 'youer' => 'youer', 'magma' => 'magma', 'mohist' => 'mohist',
        'neoforge' => 'neoforge', 'forge' => 'forge', 'legacyfabric' => 'legacy_fabric', 'fabric' => 'fabric', 'quilt' => 'quilt',
        'velocityctd' => 'velocity_ctd', 'velocity' => 'velocity', 'waterfall' => 'waterfall', 'bungeecord' => 'bungeecord', 'limbo' => 'nanolimbo',
    ];

    /**
     * Steam app id of games, for their official library logo (the transparent game logo Steam shows in the
     * library), loaded from Steam's CDN like the MCJars icons - not shipped with the theme. When an image
     * can not be loaded the coloured tile is shown instead.
     */
    private const STEAM = [
        'rust' => 252490, 'gmod' => 4000, 'ark' => 346110, 'terraria' => 105600, 'valheim' => 892970, 'palworld' => 1623730,
        'cs' => 730, 'tf2' => 440, 'l4d2' => 550, 'satisfactory' => 526870, 'factorio' => 427520, 'sevendays' => 251570,
        'dayz' => 221100, 'unturned' => 304930, 'zomboid' => 108600, 'vrising' => 1604030, 'enshrouded' => 1203620,
        'sotf' => 1326470, 'conan' => 440900, 'dst' => 322330, 'arma' => 107410, 'squad' => 393380, 'barotrauma' => 602960,
        'assetto' => 244210, 'ets2' => 227300, 'spaceengineers' => 244850, 'starbound' => 211820,
    ];

    /** @return list<string> */
    public static function ids(): array
    {
        return array_keys(self::KINDS);
    }

    public static function valid(string $id): bool
    {
        return isset(self::KINDS[$id]);
    }

    /** Detects the kind of an egg from its name, nest and Docker image. */
    public static function detect(string $name, string $nest = '', string $image = ''): string
    {
        // The egg name says the most ("Paper" in nest "Minecraft"), so it is tried alone first.
        foreach ([$name, $name . ' ' . $nest, $name . ' ' . $nest . ' ' . $image] as $text) {
            foreach (self::KINDS as $id => $kind) {
                if ($text !== '' && preg_match($kind[5], $text)) {
                    return $id;
                }
            }
        }

        return 'server';
    }

    /**
     * Public description of a kind (sent to the browser).
     *
     * @return array{id: string, label: string, icon: string, brand: bool, from: string, to: string, official: string, officialWide: bool}
     */
    public static function describe(string $id): array
    {
        $kind = self::KINDS[$id] ?? self::KINDS['server'];

        $key = isset(self::KINDS[$id]) ? $id : 'server';

        return [
            'id' => $key, 'label' => $kind[0], 'icon' => $kind[1], 'brand' => $kind[2], 'from' => $kind[3], 'to' => $kind[4],
            'official' => isset(self::OFFICIAL[$key])
                ? 'https://s3.mcjars.app/icons/' . self::OFFICIAL[$key] . '.png'
                : (isset(self::STEAM[$key]) ? 'https://cdn.cloudflare.steamstatic.com/steam/apps/' . self::STEAM[$key] . '/logo.png' : ''),
            // Steam logos are wide (the game's title logo): drawn "contained" on the colours of the game.
            'officialWide' => ! isset(self::OFFICIAL[$key]) && isset(self::STEAM[$key]),
        ];
    }

    /** @return array<string, array{id: string, label: string, icon: string, brand: bool, from: string, to: string}> */
    public static function all(): array
    {
        $out = [];
        foreach (array_keys(self::KINDS) as $id) {
            $out[$id] = self::describe($id);
        }

        return $out;
    }
}
