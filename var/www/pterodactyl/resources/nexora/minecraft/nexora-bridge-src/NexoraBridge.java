/*
 * Nexora Bridge - companion plugin of the Nexora theme's Players Manager (Pterodactyl panel).
 * Copyright (c) 2026 Pteromarket, https://pteromarket.com
 *
 * Writes what the panel can not read from the world files:
 *   plugins/NexoraBridge/live.json     online players every 2 seconds: position, world, IP address, client
 *                                      (brand + plugin channels: Lunar, Badlion, Feather, LabyMod, Forge, Fabric...),
 *                                      protocol version (ViaVersion), Bedrock device (Floodgate), ping, health
 *   plugins/NexoraBridge/history.tsv   per player and IP address: first / last seen, joins, client
 * Only files in its own folder; no network, no commands. Works on Spigot / Paper / Purpur 1.8.8 - latest.
 */
package net.nexora.bridge;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.lang.reflect.Method;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.event.player.PlayerRegisterChannelEvent;
import org.bukkit.plugin.java.JavaPlugin;
import org.bukkit.plugin.messaging.PluginMessageListener;

public final class NexoraBridge extends JavaPlugin implements Listener, PluginMessageListener {

    private static final int MAX_HISTORY = 20000;

    private final Map<UUID, String> brands = new ConcurrentHashMap<UUID, String>();
    private final Map<UUID, Set<String>> channels = new ConcurrentHashMap<UUID, Set<String>>();
    private final Map<UUID, Long> joined = new ConcurrentHashMap<UUID, Long>();
    /** "uuid|ip" -> row: uuid, name, ip, first, last, joins, client, protocol, device */
    private final Map<String, String[]> history = new LinkedHashMap<String, String[]>();
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private File folder;
    private volatile boolean historyDirty;

    @Override
    public void onEnable() {
        folder = getDataFolder();
        if (!folder.exists() && !folder.mkdirs()) {
            getLogger().warning("Could not create " + folder);
        }
        loadHistory();
        getServer().getPluginManager().registerEvents(this, this);
        for (String channel : new String[] {"minecraft:brand", "MC|Brand"}) {
            try {
                getServer().getMessenger().registerIncomingPluginChannel(this, channel, this);
            } catch (Throwable ignored) {
                // the other name on this version
            }
        }
        for (Player p : getServer().getOnlinePlayers()) {
            joined.put(p.getUniqueId(), System.currentTimeMillis());
        }
        try {
            getServer().getScheduler().runTaskTimer(this, new Runnable() {
                public void run() {
                    tick();
                }
            }, 40L, 40L);
        } catch (Throwable e) {
            getLogger().warning("Live positions are not available on this server software (" + e.getClass().getSimpleName() + ").");
        }
        getLogger().info("Nexora Bridge is on: the panel's Players Manager shows live positions, IP addresses and clients.");
    }

    @Override
    public void onDisable() {
        write("live.json", "{\"v\":1,\"time\":" + System.currentTimeMillis() + ",\"stopped\":true,\"players\":[]}");
        if (historyDirty) {
            saveHistory();
        }
        io.shutdown();
        try {
            io.awaitTermination(3, TimeUnit.SECONDS);
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
    }

    // ------------------------------------------------------------------ events

    @EventHandler
    public void onJoin(PlayerJoinEvent event) {
        final Player p = event.getPlayer();
        joined.put(p.getUniqueId(), System.currentTimeMillis());
        // The client sends its brand and channels just after joining: remember the visit a moment later.
        try {
            getServer().getScheduler().runTaskLater(this, new Runnable() {
                public void run() {
                    if (p.isOnline()) {
                        remember(p, true);
                    }
                }
            }, 60L);
        } catch (Throwable e) {
            remember(p, true);
        }
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        UUID id = event.getPlayer().getUniqueId();
        remember(event.getPlayer(), false);
        brands.remove(id);
        channels.remove(id);
        joined.remove(id);
    }

    @EventHandler
    public void onChannel(PlayerRegisterChannelEvent event) {
        UUID id = event.getPlayer().getUniqueId();
        Set<String> set = channels.get(id);
        if (set == null) {
            set = java.util.Collections.synchronizedSet(new TreeSet<String>());
            channels.put(id, set);
        }
        if (set.size() < 64) {
            set.add(event.getChannel());
        }
    }

    public void onPluginMessageReceived(String channel, Player player, byte[] message) {
        if (message == null || message.length == 0) {
            return;
        }
        // VarInt length + UTF-8
        int i = 0;
        int len = 0;
        int shift = 0;
        while (i < message.length && i < 5) {
            int b = message[i++] & 0xFF;
            len |= (b & 0x7F) << shift;
            shift += 7;
            if ((b & 0x80) == 0) {
                break;
            }
        }
        len = Math.max(0, Math.min(len, message.length - i));
        String brand = new String(message, i, len, StandardCharsets.UTF_8).trim();
        if (!brand.isEmpty()) {
            brands.put(player.getUniqueId(), brand.length() > 80 ? brand.substring(0, 80) : brand);
        }
    }

    // ------------------------------------------------------------------ live file

    private void tick() {
        StringBuilder out = new StringBuilder(512);
        out.append("{\"v\":1,\"time\":").append(System.currentTimeMillis());
        out.append(",\"software\":").append(str(getServer().getName() + " " + getServer().getVersion()));
        out.append(",\"players\":[");
        boolean first = true;
        Collection<? extends Player> online = getServer().getOnlinePlayers();
        for (Player p : online) {
            try {
                Location l = p.getLocation();
                World w = l.getWorld();
                if (!first) {
                    out.append(',');
                }
                first = false;
                UUID id = p.getUniqueId();
                out.append("{\"uuid\":").append(str(id.toString()));
                out.append(",\"name\":").append(str(p.getName()));
                out.append(",\"ip\":").append(str(ip(p)));
                out.append(",\"world\":").append(str(w == null ? "" : w.getName()));
                out.append(",\"env\":").append(str(environment(w)));
                out.append(",\"x\":").append(round(l.getX())).append(",\"y\":").append(round(l.getY())).append(",\"z\":").append(round(l.getZ()));
                out.append(",\"yaw\":").append(Math.round(l.getYaw()));
                out.append(",\"health\":").append(round(p.getHealth()));
                out.append(",\"ping\":").append(ping(p));
                out.append(",\"brand\":").append(str(brand(p)));
                out.append(",\"channels\":").append(list(channelsOf(p)));
                out.append(",\"protocol\":").append(protocol(id));
                out.append(",\"bedrock\":").append(str(bedrock(id)));
                Long since = joined.get(id);
                out.append(",\"joined\":").append(since == null ? 0 : since.longValue());
                out.append('}');
            } catch (Throwable ignored) {
                // a player who is just leaving
            }
        }
        out.append("]}");
        write("live.json", out.toString());
        if (historyDirty) {
            historyDirty = false;
            saveHistory();
        }
    }

    // ------------------------------------------------------------------ history

    private void remember(Player p, boolean visit) {
        String ip = ip(p);
        if (ip.isEmpty()) {
            return;
        }
        UUID id = p.getUniqueId();
        String key = id + "|" + ip;
        long now = System.currentTimeMillis();
        synchronized (history) {
            String[] row = history.remove(key);
            if (row == null) {
                row = new String[] {id.toString(), p.getName(), ip, String.valueOf(now), String.valueOf(now), "0", "", "0", ""};
            }
            row[1] = p.getName();
            row[4] = String.valueOf(now);
            if (visit) {
                long joins = 0;
                try {
                    joins = Long.parseLong(row[5]);
                } catch (NumberFormatException ignored) {
                    joins = 0;
                }
                row[5] = String.valueOf(joins + 1);
            }
            String client = client(brand(p), channelsOf(p));
            if (!client.isEmpty()) {
                row[6] = client;
            }
            int protocol = protocol(id);
            if (protocol > 0) {
                row[7] = String.valueOf(protocol);
            }
            String device = bedrock(id);
            if (!device.isEmpty()) {
                row[8] = device;
            }
            history.put(key, row);
            while (history.size() > MAX_HISTORY) {
                history.remove(history.keySet().iterator().next());
            }
        }
        historyDirty = true;
    }

    private void loadHistory() {
        File file = new File(folder, "history.tsv");
        if (!file.isFile()) {
            return;
        }
        try {
            BufferedReader in = new BufferedReader(new InputStreamReader(new FileInputStream(file), StandardCharsets.UTF_8));
            try {
                String line;
                while ((line = in.readLine()) != null) {
                    if (line.startsWith("#")) {
                        continue;
                    }
                    String[] c = line.split("\t", -1);
                    if (c.length >= 9) {
                        history.put(c[0] + "|" + c[2], c);
                    }
                }
            } finally {
                in.close();
            }
        } catch (Exception e) {
            getLogger().warning("Could not read history.tsv: " + e.getMessage());
        }
    }

    private void saveHistory() {
        StringBuilder out = new StringBuilder(4096);
        out.append("#uuid\tname\tip\tfirst\tlast\tjoins\tclient\tprotocol\tdevice\n");
        synchronized (history) {
            for (String[] row : history.values()) {
                for (int i = 0; i < 9; i++) {
                    if (i > 0) {
                        out.append('\t');
                    }
                    out.append(row[i].replace('\t', ' ').replace('\n', ' '));
                }
                out.append('\n');
            }
        }
        write("history.tsv", out.toString());
    }

    // ------------------------------------------------------------------ what the client is

    private String brand(Player p) {
        try {
            Method m = p.getClass().getMethod("getClientBrandName");
            Object v = m.invoke(p);
            if (v != null && !v.toString().isEmpty()) {
                return v.toString();
            }
        } catch (Throwable ignored) {
            // not Paper
        }
        String b = brands.get(p.getUniqueId());
        return b == null ? "" : b;
    }

    private List<String> channelsOf(Player p) {
        TreeSet<String> all = new TreeSet<String>();
        Set<String> seen = channels.get(p.getUniqueId());
        if (seen != null) {
            synchronized (seen) {
                all.addAll(seen);
            }
        }
        try {
            all.addAll(p.getListeningPluginChannels());
        } catch (Throwable ignored) {
            // older versions
        }
        List<String> out = new ArrayList<String>();
        for (String c : all) {
            if (out.size() >= 40) {
                break;
            }
            out.add(c);
        }
        return out;
    }

    /** A short client name from the brand and the channels (the panel does a finer job; this is for history.tsv). */
    static String client(String brand, List<String> channels) {
        String b = brand.toLowerCase();
        String all = channels.toString().toLowerCase();
        if (b.contains("lunar") || all.contains("lunar")) return "Lunar Client";
        if (b.contains("badlion") || all.contains("badlion") || all.contains("blc|")) return "Badlion Client";
        if (b.contains("feather") || all.contains("feather")) return "Feather Client";
        if (b.contains("labymod") || all.contains("labymod")) return "LabyMod";
        if (b.contains("forge") || all.contains("fml") || all.contains("forge:")) return "Forge";
        if (b.contains("quilt")) return "Quilt";
        if (b.contains("fabric") || all.contains("fabric")) return "Fabric";
        if (b.contains("optifine")) return "OptiFine";
        if (b.equals("vanilla")) return "Vanilla";
        return brand.length() > 40 ? brand.substring(0, 40) : brand;
    }

    private static String ip(Player p) {
        try {
            InetSocketAddress a = p.getAddress();
            if (a == null || a.getAddress() == null) {
                return "";
            }
            return a.getAddress().getHostAddress();
        } catch (Throwable e) {
            return "";
        }
    }

    private static String environment(World w) {
        if (w == null) {
            return "";
        }
        try {
            Object env = w.getClass().getMethod("getEnvironment").invoke(w);
            return env == null ? "" : env.toString();
        } catch (Throwable e) {
            return "";
        }
    }

    private static int ping(Player p) {
        try {
            return ((Number) p.getClass().getMethod("getPing").invoke(p)).intValue();
        } catch (Throwable ignored) {
            // 1.8 - 1.16
        }
        try {
            Object handle = p.getClass().getMethod("getHandle").invoke(p);
            return handle.getClass().getField("ping").getInt(handle);
        } catch (Throwable e) {
            return -1;
        }
    }

    private int protocol(UUID id) {
        for (String cls : new String[] {"com.viaversion.viaversion.api.Via", "us.myles.ViaVersion.api.Via"}) {
            try {
                Object api = Class.forName(cls).getMethod("getAPI").invoke(null);
                Object v = api.getClass().getMethod("getPlayerVersion", UUID.class).invoke(api, id);
                return ((Number) v).intValue();
            } catch (Throwable ignored) {
                // no ViaVersion
            }
        }
        return 0;
    }

    private String bedrock(UUID id) {
        try {
            Class<?> c = Class.forName("org.geysermc.floodgate.api.FloodgateApi");
            Object api = c.getMethod("getInstance").invoke(null);
            Object fp = api.getClass().getMethod("getPlayer", UUID.class).invoke(api, id);
            if (fp == null) {
                return "";
            }
            Object os = fp.getClass().getMethod("getDeviceOs").invoke(fp);
            return os == null ? "Bedrock" : os.toString();
        } catch (Throwable e) {
            return "";
        }
    }

    // ------------------------------------------------------------------ files

    private void write(final String name, final String text) {
        Runnable job = new Runnable() {
            public void run() {
                File tmp = new File(folder, name + ".tmp");
                File target = new File(folder, name);
                try {
                    Writer w = new OutputStreamWriter(new FileOutputStream(tmp), StandardCharsets.UTF_8);
                    try {
                        w.write(text);
                    } finally {
                        w.close();
                    }
                    if (!tmp.renameTo(target)) {
                        target.delete();
                        tmp.renameTo(target);
                    }
                } catch (Exception e) {
                    // next round
                }
            }
        };
        try {
            io.execute(job);
        } catch (Throwable e) {
            job.run(); // shutting down
        }
    }

    private static String round(double v) {
        return String.valueOf(Math.round(v * 10.0) / 10.0);
    }

    private static String list(List<String> items) {
        StringBuilder out = new StringBuilder("[");
        for (int i = 0; i < items.size(); i++) {
            if (i > 0) {
                out.append(',');
            }
            out.append(str(items.get(i)));
        }
        return out.append(']').toString();
    }

    private static String str(String s) {
        if (s == null) {
            return "\"\"";
        }
        StringBuilder out = new StringBuilder(s.length() + 2).append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') {
                out.append('\\').append(c);
            } else if (c < 0x20) {
                out.append(String.format("\\u%04x", (int) c));
            } else {
                out.append(c);
            }
        }
        return out.append('"').toString();
    }
}
