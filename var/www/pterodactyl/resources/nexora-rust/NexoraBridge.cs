// NexoraBridge: installed by the Nexora panel (Rust Players page). Do not edit, the panel replaces it on updates.
//
// The panel sends console commands and reads the answer from the data folder
// (oxide/data/NexoraBridge or carbon/data/NexoraBridge). Every command only works from the
// server console / RCON, never from a player.
//
//   nexora.players <nonce>                         players.json  every online and sleeping player
//   nexora.player <steamid> <nonce>                player_<steamid>.json  inventory, bags, cupboards, blueprints
//   nexora.items <nonce>                           items.json    every item (for "Give item")
//   nexora.heal | feed | resurrect | kill <steamid> <nonce>
//   nexora.god | freeze <steamid> <0|1> <nonce>
//   nexora.give <steamid> <shortname> <amount> <main|belt|wear|auto> <slot> <nonce>
//   nexora.amount <steamid> <main|belt|wear> <slot> <amount> <nonce>
//   nexora.remove <steamid> <main|belt|wear> <slot> <nonce>
//   nexora.clear <steamid> <main|belt|wear|all> <nonce>
// Actions write result.json: { nonce, ok, message }.

using System;
using System.Collections.Generic;
using System.Linq;
using Oxide.Core;
using UnityEngine;

namespace Oxide.Plugins
{
    [Info("NexoraBridge", "Nexora", "1.0.0")]
    [Description("Player list, inventories and admin tools for the Nexora panel.")]
    public class NexoraBridge : RustPlugin
    {
        private const string Folder = "NexoraBridge";

        private readonly HashSet<ulong> god = new HashSet<ulong>();
        private readonly Dictionary<ulong, Vector3> frozen = new Dictionary<ulong, Vector3>();
        private Timer freezeTimer;

        private class StoredState
        {
            public List<ulong> God = new List<ulong>();
            public Dictionary<ulong, float[]> Frozen = new Dictionary<ulong, float[]>();
        }

        // ------------------------------------------------------------------ lifecycle

        private void Init()
        {
            try
            {
                var state = Interface.Oxide.DataFileSystem.ReadObject<StoredState>(Folder + "/state");
                if (state != null)
                {
                    foreach (var id in state.God) god.Add(id);
                    foreach (var kv in state.Frozen)
                    {
                        if (kv.Value != null && kv.Value.Length == 3) frozen[kv.Key] = new Vector3(kv.Value[0], kv.Value[1], kv.Value[2]);
                    }
                }
            }
            catch (Exception)
            {
                // first start: no state yet
            }
        }

        private void OnServerInitialized()
        {
            freezeTimer = timer.Every(0.25f, HoldFrozen);
        }

        private void Unload()
        {
            if (freezeTimer != null) freezeTimer.Destroy();
            SaveState();
        }

        private void SaveState()
        {
            var state = new StoredState();
            state.God.AddRange(god);
            foreach (var kv in frozen) state.Frozen[kv.Key] = new[] { kv.Value.x, kv.Value.y, kv.Value.z };
            Interface.Oxide.DataFileSystem.WriteObject(Folder + "/state", state);
        }

        // ------------------------------------------------------------------ god mode & freeze

        private object OnEntityTakeDamage(BaseCombatEntity entity, HitInfo info)
        {
            if (god.Count == 0) return null;
            var player = entity as BasePlayer;
            if (player == null) return null;
            return god.Contains(Id(player)) ? (object)true : null;
        }

        private void HoldFrozen()
        {
            if (frozen.Count == 0) return;
            foreach (var kv in frozen.ToList())
            {
                var player = BasePlayer.FindByID(kv.Key);
                if (player == null || !player.IsConnected || player.IsDead()) continue;
                if (Vector3.Distance(player.transform.position, kv.Value) > 0.35f) player.Teleport(kv.Value);
            }
        }

        // ------------------------------------------------------------------ read commands

        [ConsoleCommand("nexora.players")]
        private void CmdPlayers(ConsoleSystem.Arg arg)
        {
            if (arg.Connection != null) return;
            var list = new List<object>();
            foreach (var player in BasePlayer.activePlayerList.ToList()) list.Add(Summary(player));
            foreach (var player in BasePlayer.sleepingPlayerList.ToList()) list.Add(Summary(player));
            WriteData("players", new Dictionary<string, object>
            {
                { "nonce", arg.GetString(0, "") },
                { "time", DateTime.UtcNow.ToString("o") },
                { "version", Version.ToString() },
                { "world", WorldSize() },
                { "players", list },
            });
        }

        [ConsoleCommand("nexora.player")]
        private void CmdPlayer(ConsoleSystem.Arg arg)
        {
            if (arg.Connection != null) return;
            var id = arg.GetString(0, "");
            var nonce = arg.GetString(1, "");
            var player = FindPlayer(id);
            if (player == null)
            {
                WriteData("player_" + Safe(id), new Dictionary<string, object> { { "nonce", nonce }, { "found", false } });
                return;
            }
            var data = Summary(player);
            data["nonce"] = nonce;
            data["found"] = true;
            data["time"] = DateTime.UtcNow.ToString("o");
            data["inventory"] = new Dictionary<string, object>
            {
                { "main", ContainerJson(player.inventory != null ? player.inventory.containerMain : null) },
                { "belt", ContainerJson(player.inventory != null ? player.inventory.containerBelt : null) },
                { "wear", ContainerJson(player.inventory != null ? player.inventory.containerWear : null) },
            };
            data["bags"] = Bags(Id(player));
            data["cupboards"] = Cupboards(Id(player));
            data["blueprints"] = Blueprints(player);
            WriteData("player_" + Safe(id), data);
        }

        [ConsoleCommand("nexora.items")]
        private void CmdItems(ConsoleSystem.Arg arg)
        {
            if (arg.Connection != null) return;
            var items = new List<object>();
            foreach (var def in ItemManager.itemList)
            {
                if (def == null || def.hidden) continue;
                items.Add(new Dictionary<string, object>
                {
                    { "shortname", def.shortname },
                    { "name", def.displayName != null ? def.displayName.english : def.shortname },
                    { "category", def.category.ToString() },
                    { "stack", def.stackable },
                });
            }
            WriteData("items", new Dictionary<string, object> { { "nonce", arg.GetString(0, "") }, { "items", items } });
        }

        // ------------------------------------------------------------------ actions

        [ConsoleCommand("nexora.heal")]
        private void CmdHeal(ConsoleSystem.Arg arg)
        {
            if (arg.Connection != null) return;
            var player = FindPlayer(arg.GetString(0, ""));
            if (player == null) { Result(arg.GetString(1, ""), false, "Player not found."); return; }
            if (player.IsDead()) { Result(arg.GetString(1, ""), false, "The player is dead, resurrect them first."); return; }
            if (player.IsWounded()) player.StopWounded();
            player.health = player.MaxHealth();
            var m = player.metabolism;
            if (m != null)
            {
                m.bleeding.value = 0f;
                m.radiation_poison.value = 0f;
                m.radiation_level.value = 0f;
                m.poison.value = 0f;
                m.oxygen.value = 1f;
                m.wetness.value = 0f;
                m.SendChangesToClient();
            }
            player.SendNetworkUpdate();
            Result(arg.GetString(1, ""), true, player.displayName + " is healed.");
        }

        [ConsoleCommand("nexora.feed")]
        private void CmdFeed(ConsoleSystem.Arg arg)
        {
            if (arg.Connection != null) return;
            var player = FindPlayer(arg.GetString(0, ""));
            if (player == null || player.metabolism == null) { Result(arg.GetString(1, ""), false, "Player not found."); return; }
            player.metabolism.calories.value = player.metabolism.calories.max;
            player.metabolism.hydration.value = player.metabolism.hydration.max;
            player.metabolism.SendChangesToClient();
            Result(arg.GetString(1, ""), true, player.displayName + " is fed.");
        }

        [ConsoleCommand("nexora.resurrect")]
        private void CmdResurrect(ConsoleSystem.Arg arg)
        {
            if (arg.Connection != null) return;
            var player = FindPlayer(arg.GetString(0, ""));
            var nonce = arg.GetString(1, "");
            if (player == null) { Result(nonce, false, "Player not found."); return; }
            if (player.IsWounded())
            {
                player.StopWounded();
                Result(nonce, true, player.displayName + " is back on their feet.");
                return;
            }
            if (!player.IsDead()) { Result(nonce, false, player.displayName + " is not dead."); return; }
            if (!player.IsConnected) { Result(nonce, false, "The player is offline."); return; }
            player.RespawnAt(player.transform.position, Quaternion.identity);
            Result(nonce, true, player.displayName + " is resurrected where they died.");
        }

        [ConsoleCommand("nexora.kill")]
        private void CmdKill(ConsoleSystem.Arg arg)
        {
            if (arg.Connection != null) return;
            var player = FindPlayer(arg.GetString(0, ""));
            if (player == null || player.IsDead()) { Result(arg.GetString(1, ""), false, "Player not found or already dead."); return; }
            god.Remove(Id(player));
            player.Die();
            Result(arg.GetString(1, ""), true, player.displayName + " was killed.");
        }

        [ConsoleCommand("nexora.god")]
        private void CmdGod(ConsoleSystem.Arg arg)
        {
            if (arg.Connection != null) return;
            var player = FindPlayer(arg.GetString(0, ""));
            if (player == null) { Result(arg.GetString(2, ""), false, "Player not found."); return; }
            var on = arg.GetInt(1, 0) == 1;
            if (on) god.Add(Id(player)); else god.Remove(Id(player));
            SaveState();
            Result(arg.GetString(2, ""), true, on ? "God mode is on for " + player.displayName + "." : "God mode is off for " + player.displayName + ".");
        }

        [ConsoleCommand("nexora.freeze")]
        private void CmdFreeze(ConsoleSystem.Arg arg)
        {
            if (arg.Connection != null) return;
            var player = FindPlayer(arg.GetString(0, ""));
            if (player == null) { Result(arg.GetString(2, ""), false, "Player not found."); return; }
            var on = arg.GetInt(1, 0) == 1;
            if (on) frozen[Id(player)] = player.transform.position; else frozen.Remove(Id(player));
            SaveState();
            Result(arg.GetString(2, ""), true, on ? player.displayName + " is frozen in place." : player.displayName + " can move again.");
        }

        [ConsoleCommand("nexora.give")]
        private void CmdGive(ConsoleSystem.Arg arg)
        {
            if (arg.Connection != null) return;
            var player = FindPlayer(arg.GetString(0, ""));
            var shortname = arg.GetString(1, "");
            var amount = Math.Max(1, arg.GetInt(2, 1));
            var where = arg.GetString(3, "auto");
            var slot = arg.GetInt(4, -1);
            var nonce = arg.GetString(5, "");
            if (player == null || player.inventory == null) { Result(nonce, false, "Player not found."); return; }
            var def = ItemManager.FindItemDefinition(shortname);
            if (def == null) { Result(nonce, false, "Unknown item: " + shortname); return; }
            var item = ItemManager.Create(def, amount, 0UL);
            if (item == null) { Result(nonce, false, "The item could not be made."); return; }
            var container = ContainerOf(player, where);
            var ok = container != null ? item.MoveToContainer(container, slot, true) : false;
            if (!ok) ok = player.inventory.GiveItem(item);
            if (!ok)
            {
                item.Remove();
                Result(nonce, false, "The inventory is full.");
                return;
            }
            Result(nonce, true, amount + " × " + def.displayName.english + " given to " + player.displayName + ".");
        }

        [ConsoleCommand("nexora.amount")]
        private void CmdAmount(ConsoleSystem.Arg arg)
        {
            if (arg.Connection != null) return;
            var player = FindPlayer(arg.GetString(0, ""));
            var nonce = arg.GetString(4, "");
            var container = player != null ? ContainerOf(player, arg.GetString(1, "")) : null;
            var item = container != null ? container.GetSlot(arg.GetInt(2, -1)) : null;
            if (item == null) { Result(nonce, false, "No item in that slot."); return; }
            var amount = arg.GetInt(3, 1);
            if (amount <= 0)
            {
                item.RemoveFromContainer();
                item.Remove();
                Result(nonce, true, "Item removed.");
                return;
            }
            item.amount = Math.Min(amount, Math.Max(1, item.MaxStackable()));
            item.MarkDirty();
            Result(nonce, true, "Amount set to " + item.amount + ".");
        }

        [ConsoleCommand("nexora.remove")]
        private void CmdRemove(ConsoleSystem.Arg arg)
        {
            if (arg.Connection != null) return;
            var player = FindPlayer(arg.GetString(0, ""));
            var nonce = arg.GetString(3, "");
            var container = player != null ? ContainerOf(player, arg.GetString(1, "")) : null;
            var item = container != null ? container.GetSlot(arg.GetInt(2, -1)) : null;
            if (item == null) { Result(nonce, false, "No item in that slot."); return; }
            var name = item.info.displayName.english;
            item.RemoveFromContainer();
            item.Remove();
            Result(nonce, true, name + " removed.");
        }

        [ConsoleCommand("nexora.clear")]
        private void CmdClear(ConsoleSystem.Arg arg)
        {
            if (arg.Connection != null) return;
            var player = FindPlayer(arg.GetString(0, ""));
            var where = arg.GetString(1, "all");
            var nonce = arg.GetString(2, "");
            if (player == null || player.inventory == null) { Result(nonce, false, "Player not found."); return; }
            var containers = where == "all"
                ? new[] { player.inventory.containerMain, player.inventory.containerBelt, player.inventory.containerWear }
                : new[] { ContainerOf(player, where) };
            var count = 0;
            foreach (var container in containers)
            {
                if (container == null) continue;
                foreach (var item in container.itemList.ToList())
                {
                    item.RemoveFromContainer();
                    item.Remove();
                    count++;
                }
            }
            ItemManager.DoRemoves();
            Result(nonce, true, count + " stacks removed from " + player.displayName + ".");
        }

        // ------------------------------------------------------------------ helpers

        private static ulong Id(BasePlayer player)
        {
            return player.userID;
        }

        private static BasePlayer FindPlayer(string id)
        {
            ulong uid;
            if (!ulong.TryParse(id, out uid)) return null;
            return BasePlayer.FindByID(uid) ?? BasePlayer.FindSleeping(uid);
        }

        private static string Safe(string id)
        {
            return new string(id.Where(char.IsDigit).Take(20).ToArray());
        }

        private void WriteData(string name, object data)
        {
            Interface.Oxide.DataFileSystem.WriteObject(Folder + "/" + name, data);
        }

        private void Result(string nonce, bool ok, string message)
        {
            WriteData("result", new Dictionary<string, object> { { "nonce", nonce }, { "ok", ok }, { "message", message } });
        }

        private static ItemContainer ContainerOf(BasePlayer player, string where)
        {
            if (player.inventory == null) return null;
            switch (where)
            {
                case "main": return player.inventory.containerMain;
                case "belt": return player.inventory.containerBelt;
                case "wear": return player.inventory.containerWear;
                default: return null;
            }
        }

        private static float Round(float value)
        {
            return (float)Math.Round(value, 1);
        }

        private static float WorldSize()
        {
            var size = TerrainMeta.Size.x;
            return size > 0f ? size : ConVar.Server.worldsize;
        }

        /// <summary>Map grid like the in-game map: letters left to right, numbers top to bottom.</summary>
        private static string GridOf(Vector3 pos)
        {
            var size = WorldSize();
            if (size <= 0f) return "";
            var cells = Mathf.Max(1, Mathf.FloorToInt(size / 146.3f));
            var cell = size / cells;
            var x = Mathf.Clamp(Mathf.FloorToInt((pos.x + size / 2f) / cell), 0, cells - 1);
            var z = Mathf.Clamp(Mathf.FloorToInt((size / 2f - pos.z) / cell), 0, cells - 1);
            var letters = "";
            var n = x + 1;
            while (n > 0)
            {
                var r = (n - 1) % 26;
                letters = (char)('A' + r) + letters;
                n = (n - 1) / 26;
            }
            return letters + z;
        }

        private Dictionary<string, object> Summary(BasePlayer player)
        {
            var pos = player.transform.position;
            var connection = player.net != null ? player.net.connection : null;
            var online = player.IsConnected && connection != null;
            var id = Id(player);
            var data = new Dictionary<string, object>
            {
                { "id", player.UserIDString },
                { "name", player.displayName },
                { "online", online },
                { "sleeping", player.IsSleeping() },
                { "dead", player.IsDead() },
                { "wounded", player.IsWounded() },
                { "admin", player.IsAdmin },
                { "health", Round(player.health) },
                { "max_health", Round(player.MaxHealth()) },
                { "ping", online ? Network.Net.sv.GetAveragePing(connection) : -1 },
                { "ip", online ? StripPort(connection.ipaddress) : "" },
                { "connected", online ? (int)connection.GetSecondsConnected() : 0 },
                { "position", new[] { Round(pos.x), Round(pos.y), Round(pos.z) } },
                { "grid", GridOf(pos) },
                { "god", god.Contains(id) },
                { "frozen", frozen.ContainsKey(id) },
                { "team", TeamOf(id) },
                { "scrap", Scrap(player) },
            };
            var m = player.metabolism;
            if (m != null)
            {
                data["calories"] = Round(m.calories.value);
                data["max_calories"] = Round(m.calories.max);
                data["hydration"] = Round(m.hydration.value);
                data["max_hydration"] = Round(m.hydration.max);
                data["radiation"] = Round(m.radiation_poison.value);
                data["temperature"] = Round(m.temperature.value);
                data["bleeding"] = Round(m.bleeding.value);
            }
            return data;
        }

        private static string StripPort(string address)
        {
            if (string.IsNullOrEmpty(address)) return "";
            var i = address.LastIndexOf(':');
            return i > 0 && address.IndexOf(':') == i ? address.Substring(0, i) : address;
        }

        private static int Scrap(BasePlayer player)
        {
            try
            {
                var def = ItemManager.FindItemDefinition("scrap");
                return def != null && player.inventory != null ? player.inventory.GetAmount(def.itemid) : 0;
            }
            catch (Exception)
            {
                return 0;
            }
        }

        private object TeamOf(ulong id)
        {
            try
            {
                var team = RelationshipManager.ServerInstance != null ? RelationshipManager.ServerInstance.FindPlayersTeam(id) : null;
                if (team == null) return null;
                var members = new List<object>();
                foreach (var member in team.members)
                {
                    var p = covalence.Players.FindPlayerById(member.ToString());
                    members.Add(new Dictionary<string, object>
                    {
                        { "id", member.ToString() },
                        { "name", p != null ? p.Name : member.ToString() },
                        { "online", p != null && p.IsConnected },
                        { "leader", member == team.teamLeader },
                    });
                }
                return new Dictionary<string, object> { { "id", team.teamID.ToString() }, { "members", members } };
            }
            catch (Exception)
            {
                return null;
            }
        }

        private static Dictionary<string, object> ContainerJson(ItemContainer container)
        {
            var items = new List<object>();
            if (container != null)
            {
                foreach (var item in container.itemList)
                {
                    if (item == null || item.info == null) continue;
                    string blueprint = null;
                    if (item.IsBlueprint())
                    {
                        var target = ItemManager.FindItemDefinition(item.blueprintTarget);
                        blueprint = target != null ? target.shortname : null;
                    }
                    items.Add(new Dictionary<string, object>
                    {
                        { "slot", item.position },
                        { "shortname", item.info.shortname },
                        { "name", item.info.displayName != null ? item.info.displayName.english : item.info.shortname },
                        { "amount", item.amount },
                        { "condition", item.hasCondition ? (float)Math.Round(item.conditionNormalized, 3) : -1f },
                        { "skin", item.skin.ToString() },
                        { "blueprint", blueprint },
                        { "contents", item.contents != null ? item.contents.itemList.Count : 0 },
                    });
                }
            }
            return new Dictionary<string, object> { { "capacity", container != null ? container.capacity : 0 }, { "items", items } };
        }

        private static List<object> Bags(ulong id)
        {
            var list = new List<object>();
            foreach (var entity in BaseNetworkable.serverEntities)
            {
                var bag = entity as SleepingBag;
                if (bag == null || bag.deployerUserID != id) continue;
                var pos = bag.transform.position;
                var prefab = bag.ShortPrefabName ?? "";
                list.Add(new Dictionary<string, object>
                {
                    { "name", string.IsNullOrEmpty(bag.niceName) ? "Unnamed" : bag.niceName },
                    { "kind", prefab.Contains("bed") ? "bed" : prefab.Contains("towel") ? "towel" : "bag" },
                    { "grid", GridOf(pos) },
                    { "position", new[] { Round(pos.x), Round(pos.y), Round(pos.z) } },
                });
                if (list.Count >= 100) break;
            }
            return list;
        }

        private static List<object> Cupboards(ulong id)
        {
            var list = new List<object>();
            foreach (var entity in BaseNetworkable.serverEntities)
            {
                var tc = entity as BuildingPrivlidge;
                if (tc == null || !tc.IsAuthed(id)) continue;
                var pos = tc.transform.position;
                float minutes = 0f;
                try { minutes = tc.GetProtectedMinutes(); } catch (Exception) { minutes = 0f; }
                list.Add(new Dictionary<string, object>
                {
                    { "grid", GridOf(pos) },
                    { "position", new[] { Round(pos.x), Round(pos.y), Round(pos.z) } },
                    { "authorized", tc.authorizedPlayers.Count },
                    { "owner", tc.OwnerID == id },
                    { "protected_minutes", (int)minutes },
                });
                if (list.Count >= 100) break;
            }
            return list;
        }

        private static List<object> Blueprints(BasePlayer player)
        {
            var list = new List<object>();
            try
            {
                var info = player.PersistantPlayerInfo;
                if (info == null || info.unlockedItems == null) return list;
                foreach (var itemId in info.unlockedItems)
                {
                    var def = ItemManager.FindItemDefinition(itemId);
                    if (def == null) continue;
                    list.Add(new Dictionary<string, object> { { "shortname", def.shortname }, { "name", def.displayName != null ? def.displayName.english : def.shortname } });
                }
            }
            catch (Exception)
            {
                // blueprint data not loaded for this player
            }
            return list;
        }
    }
}
