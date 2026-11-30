<?php
/* nxw:NXW-DF8D8908298B */

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:22db3b35ba
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Pterodactyl\Models\Server;

/**
 * Log Doctor (1.8.29, Theme Editor → Addons → Log Doctor).
 *
 * Known problems of game servers and bots, found in the console output: what is wrong in plain words, how to fix it
 * and (when the panel has a page for it) a button that leads there. The same rules run in the browser (the console
 * reads them from /nexora/api/log-doctor/rules) and here for shared logs, so every pattern is written in the part
 * of the regular expression syntax that PHP and JavaScript read the same way. Matched case-insensitively.
 *
 * Placeholders in the texts: {1}, {2} … the parts of the line in brackets, {java} the Java version that matches the
 * class file version in {1}.
 */
final class LogDoctor
{
    public const string TABLE = 'nexora_shared_logs';

    /** Most lines / bytes of one shared log. */
    public const int MAX_LINES = 5000;

    public const int MAX_BYTES = 1_500_000;

    /**
     * id => [severity, game ('' = any), pattern, title, text, fix steps, action]
     * action: ['eula'] (one-click fix), ['page', <server page>, <button text>], ['files', <folder>, <button text>] or [].
     */
    private const array RULES = [
        // ---------------------------------------------------------------- Minecraft (Java)
        'mc_eula' => ['error', 'minecraft', 'You need to agree to the EULA',
            'The Minecraft EULA is not accepted',
            'Minecraft only starts after you accept the Minecraft End User License Agreement (aka.ms/MinecraftEULA).',
            ['Accept the EULA (sets eula=true in eula.txt).', 'Start the server again.'], ['eula']],
        'mc_java_version' => ['error', 'minecraft', 'compiled by a more recent version of the Java Runtime \\(class file version ([0-9]+)',
            'Wrong Java version: Java {java} is needed',
            'The server software (or a plugin / mod) was built for Java {java}, but the server runs an older Java.',
            ['Open Startup and pick the Docker image "Java {java}" (or newer).', 'Restart the server.'], ['page', 'startup', 'Open Startup']],
        'mc_java_unsupported' => ['error', 'minecraft', 'UnsupportedClassVersionError',
            'Wrong Java version',
            'A part of the server needs a newer Java than the one the server runs.',
            ['Open Startup and pick a newer Java Docker image (Minecraft 1.20.5+ needs Java 21).', 'Restart the server.'], ['page', 'startup', 'Open Startup']],
        'mc_java_too_new' => ['error', 'minecraft', 'Unsupported Java detected|requires running the server with Java 8|Unsupported class file major version ([0-9]+)',
            'Java is too new for this version',
            'Older Minecraft versions and mod loaders (Forge 1.16 and older) only run on old Java versions, usually Java 8 or 11.',
            ['Open Startup and pick the Java 8 (or Java 11) Docker image.', 'Restart the server.'], ['page', 'startup', 'Open Startup']],
        'mc_bind' => ['error', 'minecraft', 'FAILED TO BIND TO PORT|Address already in use|BindException',
            'The port is already in use',
            'The server tries to listen on a port that is taken, or that is not one of the ports of this server.',
            ['Open server.properties and set server-port to the port shown on the Network page (or leave it to the panel).', 'Make sure no other copy of the server is still running, then start again.'], ['page', 'network', 'Open Network']],
        'mc_oom' => ['error', '', 'java\\.lang\\.OutOfMemoryError|There is insufficient memory for the Java Runtime',
            'The server ran out of memory',
            'Java used all the memory it was given. Usually too many plugins / mods, a high view distance or many loaded chunks.',
            ['Lower view-distance / simulation-distance in server.properties.', 'Remove plugins or mods you do not need, pre-generate the world.', 'Upgrade to a plan with more memory.'], ['page', 'properties', 'Server Properties']],
        'mc_heap' => ['error', 'minecraft', 'Could not reserve enough space for|Invalid maximum heap size|Initial heap size set to a larger value',
            'Java can not get the memory it asks for',
            'The startup command asks for more memory (-Xmx / -Xms) than the server has.',
            ['Open Startup and lower the memory values of the startup command, or leave them to the panel.'], ['page', 'startup', 'Open Startup']],
        'mc_jar_missing' => ['error', '', 'Unable to access jarfile ([^ ]+)|Error: Unable to access jarfile',
            'The server file {1} is missing',
            'The startup command starts a .jar file that does not exist in the server folder.',
            ['Open Startup and check the server jar file name.', 'Or install the server software again (Versions Manager or Settings → Reinstall).'], ['page', 'startup', 'Open Startup']],
        'mc_plugin_load' => ['warn', 'minecraft', "Could not load '(plugins/[^']+)'",
            'A plugin could not be loaded: {1}',
            'The plugin is broken, made for another Minecraft version, or needs another plugin that is missing.',
            ['Look at the lines under this one for the reason (often "Unknown dependency").', 'Update or remove the plugin from the plugins folder.'], ['files', '/plugins', 'Open plugins']],
        'mc_plugin_depend' => ['warn', 'minecraft', 'Unknown/missing dependency plugins: \\[([^\\]]+)\\]',
            'A plugin needs: {1}',
            'A plugin depends on other plugins that are not installed.',
            ['Install {1} (Plugin Installer), then restart.'], ['page', 'plugins', 'Plugin Installer']],
        'mc_api_version' => ['warn', 'minecraft', 'Unsupported API version ([0-9.]+)',
            'A plugin is made for a newer Minecraft ({1})',
            'The plugin needs a newer Minecraft / Paper version than the server runs.',
            ['Update the server (Versions Manager) or install an older version of the plugin.'], ['page', 'software', 'Versions Manager']],
        'mc_mod_missing' => ['error', 'minecraft', 'requires ([A-Za-z0-9_.-]+ [^ ]+) .{0,40}(?:which is missing|but only the wrong version is present)|Missing or unsupported mandatory dependencies',
            'A mod needs another mod',
            'One of the mods needs a mod (or a version of it) that is not installed. Fabric / Forge stop the start for this.',
            ['Read the lines around this one: they name the mod and the version it needs.', 'Install it with the Mods Manager, or remove the mod that needs it.'], ['page', 'mods', 'Mods Manager']],
        'mc_mod_client' => ['error', 'minecraft', 'Attempted to load class net/minecraft/client|for invalid dist DEDICATED_SERVER',
            'A client-only mod is installed on the server',
            'Some mods (shaders, minimaps, HUD mods) only work in the game client and crash a server.',
            ['Find the mod named in the lines above and remove it from the mods folder.'], ['files', '/mods', 'Open mods']],
        'mc_tick' => ['error', 'minecraft', 'Exception in server tick loop|Encountered an unexpected exception|---- Minecraft Crash Report ----',
            'The server crashed',
            'Minecraft wrote a crash report. The lines right under "Description" and the first "Caused by" usually name the plugin or mod.',
            ['Open the crash-reports folder and read the newest report.', 'Update or remove the plugin / mod it names.'], ['files', '/crash-reports', 'Crash reports']],
        'mc_watchdog' => ['warn', 'minecraft', 'A single server tick took ([0-9.]+) seconds|The server has stopped responding',
            'The server froze for {1} seconds',
            'One game tick took far too long, usually a plugin, a huge farm or loading chunks.',
            ['Use /spark profiler (Paper) to find the cause.', 'Turn on the freeze check of the Server Watchdog to restart frozen servers automatically.'], ['page', 'watchdog', 'Watchdog']],
        'mc_lag' => ['info', 'minecraft', "Can't keep up! Is the server overloaded\\? Running ([0-9]+)ms",
            'The server is lagging',
            'The server is {1} ms behind. Short warnings right after the start are normal.',
            ['Lower the view distance, limit entities and redstone, pre-generate the world.'], ['page', 'properties', 'Server Properties']],
        'mc_chunk' => ['warn', 'minecraft', 'Failed to read chunk|Couldn\'t load chunk|Chunk file at .{0,60} is in the wrong location',
            'Damaged chunks in the world',
            'Parts of the world file could not be read, usually after a crash or a full disk.',
            ['Make a backup now.', 'Restore an older backup, or let the server rebuild the damaged chunks.'], ['page', 'backups', 'Backups']],
        'mc_session' => ['info', 'minecraft', 'Failed to verify username|Authentication servers are down|moved too quickly',
            'Players are having trouble joining',
            'Mojang\'s login servers did not answer, or a player moved in a way the server did not accept.',
            ['Usually nothing to do: it passes by itself. Check status.mojang.com if it keeps happening.'], []],
        'mc_outdated' => ['info', 'minecraft', 'You are ([0-9]+) version\\(s\\) behind|Version ([^ ]+) is available',
            'An update is available',
            'A newer build of the server software exists.',
            ['Update with the Versions Manager after a backup.'], ['page', 'software', 'Versions Manager']],
        // ---------------------------------------------------------------- FiveM / RedM
        'fivem_license' => ['error', 'fivem', 'No license key was specified|sv_licenseKey|license key authentication failed|Server license key authentication failed',
            'The FiveM license key is missing or wrong',
            'FiveM servers need a key from portal.cfx.re that is bound to the server\'s IP address.',
            ['Create a key on portal.cfx.re (Server Registration Keys).', 'Paste it into the license key variable on the Startup page and restart.'], ['page', 'startup', 'Open Startup']],
        'fivem_resource' => ['warn', 'fivem', "Couldn't find resource ([A-Za-z0-9_.-]+)|Could not find resource ([A-Za-z0-9_.-]+)",
            'Resource {1} is missing',
            'server.cfg starts a resource that is not in the resources folder.',
            ['Upload the resource into resources/, or remove "ensure {1}" from server.cfg.'], ['files', '/resources', 'Open resources']],
        'fivem_artifact' => ['warn', 'fivem', 'server artifact is outdated|This server version is outdated|Please update your server artifacts',
            'The FXServer build is old',
            'Old artifacts miss fixes and newer game builds.',
            ['Pick a recommended artifact in the FiveM Manager.'], ['page', 'artifacts', 'FiveM Manager']],
        'fivem_mysql' => ['error', 'fivem', 'oxmysql.{0,40}(?:ECONNREFUSED|Access denied|ER_ACCESS_DENIED|Unknown database)|mysql_connection_string',
            'The database connection failed',
            'oxmysql / mysql-async can not log in to the database.',
            ['Open Databases and use "Connect to FiveM" to write the right connection string into server.cfg.'], ['page', 'databases', 'Databases']],
        // ---------------------------------------------------------------- Rust
        'rust_plugin' => ['warn', 'rust', 'Error while compiling:? ([A-Za-z0-9_]+)|Failed to compile:? ([A-Za-z0-9_]+)',
            'Plugin {1} does not compile',
            'An Oxide / Carbon plugin has errors, usually after a Rust update.',
            ['Update the plugin (Rust Mods) or remove it until its author updates it.'], ['page', 'rust', 'Rust Mods']],
        'rust_steam' => ['error', 'rust', 'Steam Login Failure|steamcmd.{0,40}(?:Failed|error)',
            'The Rust update from Steam failed',
            'SteamCMD could not download the server files.',
            ['Restart in a few minutes (Steam may be busy).', 'Make sure the server has free disk space.'], []],
        // ---------------------------------------------------------------- Bots and apps
        'node_module' => ['error', '', "Error: Cannot find module '([^']+)'",
            'Node.js package missing: {1}',
            'The app needs a package that is not installed in node_modules.',
            ['Add {1} to package.json (dependencies) or the packages variable on the Startup page.', 'Restart: the egg runs npm install on start.'], ['page', 'startup', 'Open Startup']],
        'python_module' => ['error', '', "ModuleNotFoundError: No module named '([^']+)'",
            'Python package missing: {1}',
            'The script imports a package that is not installed.',
            ['Add {1} to requirements.txt (or the packages variable on the Startup page) and restart.'], ['page', 'startup', 'Open Startup']],
        'discord_token' => ['error', '', 'TokenInvalid|An invalid token was provided|Improper token has been passed|401 Unauthorized.{0,40}discord',
            'The Discord bot token is wrong',
            'Discord did not accept the bot token (it was reset, copied wrong, or is a user token).',
            ['Reset the token in the Discord Developer Portal → Bot and paste the new one into your config / Startup variable.'], ['page', 'startup', 'Open Startup']],
        'discord_intents' => ['error', '', 'Used disallowed intents|DisallowedIntents|PrivilegedIntentsRequired',
            'The Discord bot needs privileged intents',
            'The bot asks for Message Content, Members or Presence, but they are off in the Developer Portal.',
            ['Discord Developer Portal → your app → Bot → turn on the intents the bot uses, then restart.'], []],
        // ---------------------------------------------------------------- Any server
        'disk_full' => ['error', '', 'No space left on device|Disk quota exceeded|not enough disk space',
            'The disk is full',
            'The server used all its disk space; files can not be written (worlds and configs can get damaged).',
            ['Delete old backups, logs and unused worlds in Files.', 'Or upgrade to a plan with more disk.'], ['files', '/', 'Open Files']],
        'permission_denied' => ['warn', '', 'Permission denied|EACCES',
            'A file can not be opened (permission denied)',
            'The server process may not read or write a file, often after files were uploaded with another tool.',
            ['Re-upload the file through the panel, or reinstall the server software.'], ['files', '/', 'Open Files']],
        'port_in_use' => ['error', '', 'EADDRINUSE|address already in use|Only one usage of each socket address',
            'The port is already in use',
            'The app tries to use a port that is taken, or not one of the ports of this server.',
            ['Use the port from the Network page (the SERVER_PORT variable) in your config.'], ['page', 'network', 'Open Network']],
        'killed' => ['warn', '', 'Killed$|exit code 137|OOMKilled',
            'The server was stopped for using too much memory',
            'The system ended the process because it used more memory than the plan allows.',
            ['Lower the memory use (plugins, view distance, caches) or upgrade the plan.'], []],
    ];

    /** The rules for the browser. @return list<array<string, mixed>> */
    public static function rules(): array
    {
        $out = [];
        foreach (self::RULES as $id => [$severity, $game, $pattern, $title, $text, $fix, $action]) {
            $out[] = ['id' => $id, 'severity' => $severity, 'game' => $game, 'pattern' => $pattern, 'title' => $title, 'text' => $text, 'fix' => $fix, 'action' => $action];
        }

        return $out;
    }

    /** "minecraft", "fivem", "rust" or "" for the egg kind of a server (which rules apply). */
    public static function gameOf(string $kind): string
    {
        return match (true) {
            in_array($kind, ['fivem', 'redm'], true) => 'fivem',
            $kind === 'rust' => 'rust',
            GameQuery::protocolsFor($kind) === ['minecraft'] || $kind === 'bedrock' => 'minecraft',
            default => '',
        };
    }

    /**
     * Problems in a log, the most important first, each once (with the line it was first found on).
     *
     * @param  list<string>  $lines
     * @return list<array<string, mixed>>
     */
    public static function analyze(array $lines, string $game): array
    {
        $found = [];
        $used = [];
        foreach (self::RULES as $id => [$severity, $ruleGame, $pattern, $title, $text, $fix, $action]) {
            if ($ruleGame !== '' && $game !== '' && $ruleGame !== $game) {
                continue;
            }
            $regex = '~' . str_replace('~', '\\~', $pattern) . '~i';
            foreach ($lines as $n => $line) {
                if (! preg_match($regex, $line, $m)) {
                    continue;
                }
                // one problem per line: the more exact rule (listed first) wins
                if (isset($used[$n])) {
                    continue;
                }
                $used[$n] = true;
                $fill = static function (string $s) use ($m): string {
                    $groups = array_values(array_filter(array_slice($m, 1), static fn ($g) => $g !== ''));
                    $s = preg_replace_callback('/\{(\d)\}/', static fn (array $x): string => $groups[(int) $x[1] - 1] ?? '', $s) ?? $s;
                    if (str_contains($s, '{java}')) {
                        $class = (int) ($groups[0] ?? 0);
                        $s = str_replace('{java}', $class > 44 ? (string) ($class - 44) : 'newer', $s);
                    }

                    return trim(preg_replace('/ {2,}/', ' ', $s) ?? $s);
                };
                $found[] = [
                    'id' => $id,
                    'severity' => $severity,
                    'title' => $fill($title),
                    'text' => $fill($text),
                    'fix' => array_map($fill, $fix),
                    'line' => $n + 1,
                ];
                break;
            }
        }
        $rank = ['error' => 0, 'warn' => 1, 'info' => 2];
        usort($found, static fn (array $a, array $b): int => [$rank[$a['severity']], $a['line']] <=> [$rank[$b['severity']], $b['line']]);

        return array_slice($found, 0, 8);
    }

    /** Removes what must never be public: addresses, e-mails, tokens, keys, passwords, webhook URLs. */
    public static function redact(string $text): string
    {
        $hidden = '[hidden]';
        $patterns = [
            // webhook / invite URLs with secrets, URLs with credentials
            '~https?://[^\s/]*discord(?:app)?\.com/api/webhooks/[^\s"\']+~i',
            '~(https?://)[^\s:/@]+:[^\s@/]+@~i',
            // Discord bot tokens, FiveM keys, JWTs, Steam API keys, long hex / base64 secrets after a key word
            '~\b[MNO][A-Za-z\d_-]{23,27}\.[A-Za-z\d_-]{6}\.[A-Za-z\d_-]{27,40}\b~',
            '~\bcfxk_[A-Za-z0-9_]{10,}\b~i',
            '~\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b~',
            '~\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{10,}\b~',
            '~\bghp_[A-Za-z0-9]{30,}\b~',
            '~((?:password|passwd|pwd|secret|token|api[_-]?key|license[_-]?key|sv_licenseKey|rcon[_.-]?password|auth)["\']?\s*[:=]\s*["\']?)[^\s"\',;]+~i',
            '~(set\s+(?:sv_licenseKey|steam_webApiKey|rcon_password|mysql_connection_string)\s+)("[^"]*"|\S+)~i',
            // e-mail addresses
            '~\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b~',
            // IPv4 (not version numbers like 1.20.4) and IPv6
            '~(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])~',
            '~(?<![\w:])(?:[A-Fa-f0-9]{1,4}:){4,7}[A-Fa-f0-9]{1,4}(?![\w:])~',
        ];
        foreach ($patterns as $i => $p) {
            $text = (string) preg_replace_callback($p, static function (array $m) use ($i, $hidden): string {
                // keep the key word ("password=", "set sv_licenseKey ") and the URL scheme
                if (in_array($i, [1], true)) {
                    return $m[1] . $hidden . '@';
                }
                if (in_array($i, [7, 8], true)) {
                    return $m[1] . $hidden;
                }

                return $hidden;
            }, $text);
        }

        return $text;
    }

    /**
     * Stores a shared log. Returns its id.
     *
     * @param  list<string>  $lines
     */
    public static function share(Server $server, int $userId, array $lines, int $days): string
    {
        $lines = array_slice(array_values(array_map(static fn ($l): string => mb_substr(self::strip((string) $l), 0, 4000), $lines)), -self::MAX_LINES);
        $content = self::redact(implode("\n", $lines));
        if (strlen($content) > self::MAX_BYTES) {
            $content = substr($content, -self::MAX_BYTES);
            $content = substr($content, (int) strpos($content, "\n") + 1);
        }
        $kind = Watchdog::kindOf($server);
        $game = self::gameOf($kind);
        $findings = self::analyze(explode("\n", $content), $game);
        $id = Str::lower(Str::random(10));
        DB::table(self::TABLE)->insert([
            'id' => $id,
            'server_id' => (int) $server->id,
            'user_id' => $userId,
            'title' => mb_substr((string) $server->name, 0, 120),
            'game' => mb_substr($kind, 0, 40),
            'lines' => substr_count($content, "\n") + 1,
            'content' => $content,
            'findings' => json_encode($findings, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'created_at' => now(),
            'expires_at' => now()->addDays(max(1, min(30, $days))),
        ]);

        // expired logs of every server, and at most 30 shared logs per server: the oldest go first
        DB::table(self::TABLE)->where('expires_at', '<', now())->delete();
        $old = DB::table(self::TABLE)->where('server_id', $server->id)->orderByDesc('created_at')->skip(30)->take(100)->pluck('id')->all();
        if ($old !== []) {
            DB::table(self::TABLE)->whereIn('id', $old)->delete();
        }

        return $id;
    }

    /** Colour codes (ANSI, Minecraft §) and control characters out. */
    public static function strip(string $line): string
    {
        $line = (string) preg_replace('/\x1B\[[0-9;?]*[ -\/]*[@-~]/', '', $line);
        $line = (string) preg_replace('/\x{00A7}[0-9A-FK-ORX]/iu', '', $line);

        return (string) preg_replace('/[\x00-\x08\x0B-\x1F\x7F]/', '', $line);
    }

    /** Level of a line for the colours of the shared log page. */
    public static function level(string $line): string
    {
        return match (true) {
            (bool) preg_match('/\b(ERROR|SEVERE|FATAL|CRITICAL|Traceback)\b|[a-z](Exception|Error)\b|^\s+at [a-z]/i', $line) => 'error',
            (bool) preg_match('/\bWARN(ING)?\b/i', $line) => 'warn',
            (bool) preg_match('/^\s*(\[[^\]]*\]\s*)?>|container@pterodactyl|\[Pterodactyl Daemon\]/i', $line) => 'daemon',
            default => '',
        };
    }
}
