/*
 * Nexora Hibernate - part of the free servers of this host (Nexora theme for the Pterodactyl panel).
 * Copyright (c) 2026 Pteromarket, https://pteromarket.com
 *
 * When nobody has been online for a few minutes the server hibernates: the worlds are saved, every chunk is
 * unloaded (spawn chunks too), memory is given back, so the server uses almost no CPU. The server list then shows
 * the host's hibernation message. The first player who joins wakes it up.
 *
 * Managed by the panel: plugins/NexoraHibernate/config.properties is written by the panel, the plugin reports to
 * plugins/NexoraHibernate/state.json. It can not be switched off with PlugMan / ServerUtils; the panel puts it back
 * when it is removed and restarts a server that runs without it.
 */
package net.nexora.hibernate;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Reader;
import java.io.Writer;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Properties;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.bukkit.Chunk;
import org.bukkit.World;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerCommandPreprocessEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerLoginEvent;
import org.bukkit.event.server.ServerCommandEvent;
import org.bukkit.event.server.ServerListPingEvent;
import org.bukkit.plugin.java.JavaPlugin;

public final class NexoraHibernate extends JavaPlugin implements Listener {

    private static final String NAME = "nexorahibernate";

    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final Map<String, Object> keepSpawn = new HashMap<String, Object>();
    private File folder;
    private long configStamp = -1;

    private int idleMinutes = 5;
    private String motd = "&eServer is currently hibernating\n&7Join to wake it up";
    private String wakeMessage = "&aThe server woke up. Have fun!";
    private String hibernateLog = "No players for {minutes} minutes: hibernating.";
    private String blockedMessage = "&cNexora Hibernate is part of this free server and can not be disabled.";

    private volatile boolean hibernating;
    private long emptySince = System.currentTimeMillis();
    private long hibernatedAt;
    private int wakes;
    private long wokeAt;

    @Override
    public void onEnable() {
        folder = getDataFolder();
        if (!folder.exists() && !folder.mkdirs()) {
            getLogger().warning("Could not create " + folder);
        }
        loadConfig();
        getServer().getPluginManager().registerEvents(this, this);
        getServer().getScheduler().runTaskTimer(this, new Runnable() {
            public void run() {
                tick();
            }
        }, 200L, 200L); // every 10 seconds
        if (!getServer().getOnlinePlayers().isEmpty()) {
            emptySince = 0;
        }
        writeState(false);
        getLogger().info("Free server hibernation is on: the server hibernates after " + idleMinutes + " minute(s) without players.");
    }

    @Override
    public void onDisable() {
        // A normal shutdown, or somebody disabled it: the panel sees "disabled" and restarts a running server.
        writeState(true);
        io.shutdown();
        try {
            io.awaitTermination(2, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    // ------------------------------------------------------------------ timer

    private void tick() {
        loadConfig();
        int online = getServer().getOnlinePlayers().size();
        long now = System.currentTimeMillis();
        if (online > 0) {
            emptySince = 0;
            if (hibernating) {
                wake("a player is online");
            }
        } else {
            if (emptySince == 0) {
                emptySince = now;
            }
            if (!hibernating && now - emptySince >= idleMinutes * 60_000L) {
                hibernate();
            } else if (hibernating) {
                unloadChunks(); // things the server loaded again meanwhile (redstone clocks, plugins)
            }
        }
        writeState(false);
    }

    private void hibernate() {
        hibernating = true;
        hibernatedAt = System.currentTimeMillis();
        getLogger().info(hibernateLog.replace("{minutes}", String.valueOf(idleMinutes)));
        for (World w : getServer().getWorlds()) {
            try {
                w.save();
            } catch (Throwable ignored) {
                // saved by the server anyway
            }
            keepSpawn.put(w.getName(), spawnSetting(w));
            setSpawnLoaded(w, false);
        }
        unloadChunks();
        System.gc();
    }

    private void wake(String why) {
        if (!hibernating) {
            return;
        }
        hibernating = false;
        wakes++;
        wokeAt = System.currentTimeMillis();
        emptySince = 0;
        for (World w : getServer().getWorlds()) {
            Object before = keepSpawn.get(w.getName());
            if (before != null) {
                restoreSpawn(w, before);
            }
        }
        keepSpawn.clear();
        getLogger().info("Waking up (" + why + ").");
        writeState(false);
    }

    private void unloadChunks() {
        for (World w : getServer().getWorlds()) {
            try {
                for (Chunk c : w.getLoadedChunks()) {
                    c.unload(true);
                }
            } catch (Throwable ignored) {
                // a chunk that is in use stays
            }
        }
    }

    /** Spawn chunks: setKeepSpawnInMemory (old versions) or the spawnChunkRadius game rule (1.20.5+). */
    private Object spawnSetting(World w) {
        try {
            Object gameRule = Class.forName("org.bukkit.GameRule").getField("SPAWN_CHUNK_RADIUS").get(null);
            Method get = w.getClass().getMethod("getGameRuleValue", Class.forName("org.bukkit.GameRule"));
            return new Object[] {"rule", get.invoke(w, gameRule)};
        } catch (Throwable ignored) {
            // older version
        }
        try {
            return new Object[] {"keep", w.getClass().getMethod("getKeepSpawnInMemory").invoke(w)};
        } catch (Throwable e) {
            return null;
        }
    }

    private void setSpawnLoaded(World w, boolean loaded) {
        try {
            Class<?> rule = Class.forName("org.bukkit.GameRule");
            Object gameRule = rule.getField("SPAWN_CHUNK_RADIUS").get(null);
            w.getClass().getMethod("setGameRule", rule, Object.class).invoke(w, gameRule, Integer.valueOf(loaded ? 2 : 0));
            return;
        } catch (Throwable ignored) {
            // older version
        }
        try {
            w.getClass().getMethod("setKeepSpawnInMemory", boolean.class).invoke(w, Boolean.valueOf(loaded));
        } catch (Throwable ignored) {
            // not available
        }
    }

    private void restoreSpawn(World w, Object saved) {
        if (!(saved instanceof Object[])) {
            return;
        }
        Object[] s = (Object[]) saved;
        try {
            if ("rule".equals(s[0])) {
                Class<?> rule = Class.forName("org.bukkit.GameRule");
                Object gameRule = rule.getField("SPAWN_CHUNK_RADIUS").get(null);
                w.getClass().getMethod("setGameRule", rule, Object.class).invoke(w, gameRule, s[1]);
            } else {
                w.getClass().getMethod("setKeepSpawnInMemory", boolean.class).invoke(w, s[1]);
            }
        } catch (Throwable ignored) {
            // nothing to restore
        }
    }

    // ------------------------------------------------------------------ events

    @EventHandler
    public void onPing(ServerListPingEvent event) {
        if (hibernating) {
            event.setMotd(color(motd));
        }
    }

    @EventHandler
    public void onLogin(PlayerLoginEvent event) {
        wake("a player is joining");
    }

    @EventHandler
    public void onJoin(PlayerJoinEvent event) {
        emptySince = 0;
        if (wakeMessage.length() > 0 && System.currentTimeMillis() - wokeAt < 30_000L) {
            event.getPlayer().sendMessage(color(wakeMessage));
        }
    }

    /** PlugMan, PlugManX, ServerUtils, ...: any command that names this plugin is refused. */
    @EventHandler
    public void onPlayerCommand(PlayerCommandPreprocessEvent event) {
        if (blocked(event.getMessage())) {
            event.setCancelled(true);
            event.getPlayer().sendMessage(color(blockedMessage));
        }
    }

    @EventHandler
    public void onConsoleCommand(ServerCommandEvent event) {
        if (!blocked(event.getCommand())) {
            return;
        }
        try {
            event.getClass().getMethod("setCancelled", boolean.class).invoke(event, Boolean.TRUE);
        } catch (Throwable e) {
            event.setCommand("nexorahibernate-blocked");
        }
        getLogger().warning("Refused \"" + event.getCommand() + "\": Nexora Hibernate can not be disabled on this free server.");
    }

    static boolean blocked(String line) {
        if (line == null) {
            return false;
        }
        String l = line.toLowerCase(Locale.ROOT).trim();
        if (l.startsWith("/")) {
            l = l.substring(1);
        }
        if (!l.contains(NAME) && !l.contains("nexora_hibernate") && !l.contains("nexora-hibernate")) {
            return false;
        }
        String first = l.split("\\s+")[0];
        int colon = first.indexOf(':');
        if (colon >= 0) {
            first = first.substring(colon + 1);
        }
        // only our own (non existing) command name is allowed through
        return !first.equals("nexorahibernate-blocked");
    }

    // ------------------------------------------------------------------ config and state

    private void loadConfig() {
        File file = new File(folder, "config.properties");
        long stamp = file.isFile() ? file.lastModified() + file.length() : 0;
        if (stamp == configStamp) {
            return;
        }
        configStamp = stamp;
        if (stamp == 0) {
            return;
        }
        Properties p = new Properties();
        try {
            Reader r = new InputStreamReader(new FileInputStream(file), StandardCharsets.UTF_8);
            try {
                p.load(r);
            } finally {
                r.close();
            }
        } catch (Exception e) {
            getLogger().warning("Could not read config.properties: " + e.getMessage());
            return;
        }
        try {
            idleMinutes = Math.max(1, Math.min(240, Integer.parseInt(p.getProperty("idle-minutes", "5").trim())));
        } catch (NumberFormatException ignored) {
            idleMinutes = 5;
        }
        motd = p.getProperty("motd", motd).replace("\\n", "\n");
        wakeMessage = p.getProperty("wake-message", wakeMessage);
        hibernateLog = p.getProperty("console-message", hibernateLog);
        blockedMessage = p.getProperty("blocked-message", blockedMessage);
    }

    private void writeState(boolean disabled) {
        final String json = "{\"v\":1,\"time\":" + System.currentTimeMillis()
            + ",\"hibernating\":" + hibernating
            + ",\"since\":" + (hibernating ? hibernatedAt : 0)
            + ",\"players\":" + safeOnline()
            + ",\"idle_minutes\":" + idleMinutes
            + ",\"wakes\":" + wakes
            + ",\"disabled\":" + disabled + "}";
        Runnable job = new Runnable() {
            public void run() {
                File tmp = new File(folder, "state.json.tmp");
                File target = new File(folder, "state.json");
                try {
                    Writer w = new OutputStreamWriter(new FileOutputStream(tmp), StandardCharsets.UTF_8);
                    try {
                        w.write(json);
                    } finally {
                        w.close();
                    }
                    if (!tmp.renameTo(target)) {
                        target.delete();
                        tmp.renameTo(target);
                    }
                } catch (Exception ignored) {
                    // next time
                }
            }
        };
        if (disabled) {
            job.run();
        } else {
            try {
                io.execute(job);
            } catch (Throwable e) {
                job.run();
            }
        }
    }

    private int safeOnline() {
        try {
            return getServer().getOnlinePlayers().size();
        } catch (Throwable e) {
            return 0;
        }
    }

    /** &-colour codes and &#rrggbb (1.16+) to section signs. */
    static String color(String s) {
        StringBuilder out = new StringBuilder(s.length() + 16);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '&' && i + 7 < s.length() && s.charAt(i + 1) == '#' && isHex(s, i + 2, 6)) {
                out.append('§').append('x');
                for (int k = 0; k < 6; k++) {
                    out.append('§').append(s.charAt(i + 2 + k));
                }
                i += 7;
            } else if (c == '&' && i + 1 < s.length() && "0123456789abcdefklmnorABCDEFKLMNOR".indexOf(s.charAt(i + 1)) >= 0) {
                out.append('§').append(Character.toLowerCase(s.charAt(i + 1)));
                i++;
            } else {
                out.append(c);
            }
        }
        return out.toString();
    }

    private static boolean isHex(String s, int from, int n) {
        if (from + n > s.length()) {
            return false;
        }
        for (int i = from; i < from + n; i++) {
            if ("0123456789abcdefABCDEF".indexOf(s.charAt(i)) < 0) {
                return false;
            }
        }
        return true;
    }
}
