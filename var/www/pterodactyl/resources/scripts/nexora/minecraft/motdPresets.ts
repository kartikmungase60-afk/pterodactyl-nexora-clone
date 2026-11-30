/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ccbe3ac32f
 */
/*
 * Ready-made MOTDs for the MOTD Creator. Every preset is a function of the server name
 * and returns the two lines. Presets marked `hex` use §x colours (Paper / Spigot 1.16+);
 * when HEX is switched off they are converted to the nearest classic colours.
 */

export type PresetCategory = 'popular' | 'gamemode' | 'status' | 'event' | 'gradient' | 'minimal';

export interface MotdPreset {
    id: string;
    name: string;
    cat: PresetCategory;
    hex?: boolean;
    lines: (name: string) => [string, string];
}

export const PRESET_CATEGORIES: { id: PresetCategory | 'all' | 'mine'; label: string; icon: string }[] = [
    { id: 'all', label: 'All', icon: 'border-all' },
    { id: 'popular', label: 'Popular', icon: 'fire' },
    { id: 'gamemode', label: 'Game modes', icon: 'gamepad' },
    { id: 'status', label: 'Status', icon: 'circle-info' },
    { id: 'event', label: 'Events & sales', icon: 'gift' },
    { id: 'gradient', label: 'Gradients (HEX)', icon: 'wand-magic-sparkles' },
    { id: 'minimal', label: 'Minimal', icon: 'minus' },
    { id: 'mine', label: 'My presets', icon: 'star' },
];

const h = (n: number) => n.toString(16).padStart(2, '0');
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/** Text coloured with a left-to-right gradient (HEX, §x codes). */
export function grad(text: string, from: string, to: string, bold = false): string {
    const a = rgb(from);
    const b = rgb(to);
    const chars = Array.from(text);
    const steps = Math.max(1, chars.length - 1);
    return chars
        .map((ch, i) => {
            const col = a.map((v, k) => h(Math.round(v + (b[k] - v) * (i / steps)))).join('');
            return `§x${Array.from(col).map((d) => `§${d}`).join('')}${bold ? '§l' : ''}${ch}`;
        })
        .join('');
}

export const MOTD_PRESETS: MotdPreset[] = [
    // popular
    { id: 'welcome', name: 'Welcome', cat: 'popular', lines: (n) => [`§6§l${n} §7» §fWelcome!`, '§7Survival · Friends · §aOnline now'] },
    { id: 'survival', name: 'Survival', cat: 'popular', lines: (n) => [`§a§l✦ ${n} ✦`, '§7Classic survival §8| §e1.21 §8| §bJoin us!'] },
    { id: 'smp', name: 'Friendly SMP', cat: 'popular', lines: (n) => [`§e§l${n} §8» §a§lSMP`, '§7No griefing §8• §7Friendly community §8• §7Events'] },
    { id: 'network', name: 'Network', cat: 'popular', lines: (n) => [`§b§l${n} §8§l| §f§lNETWORK`, '§7Minigames §8• §7Skyblock §8• §7Factions'] },
    { id: 'newserver', name: 'New server', cat: 'popular', lines: (n) => [`§a§l★ ${n} §f§lIS OPEN! §a§l★`, '§7Fresh world §8• §7Join now and be first!'] },
    { id: 'discord', name: 'Join Discord', cat: 'popular', lines: (n) => [`§9§l${n} §8» §7Community`, '§7Discord §8» §b§ndiscord.gg/yourlink'] },
    // game modes
    { id: 'skyblock', name: 'Skyblock', cat: 'gamemode', lines: (n) => [`§b§l☁ ${n} §f§lSKYBLOCK §b§l☁`, '§7Islands §8• §7Custom items §8• §7Economy'] },
    { id: 'factions', name: 'Factions', cat: 'gamemode', lines: (n) => [`§c§l⚔ ${n} §4§lFACTIONS §c§l⚔`, '§7Raid §8• §7Claim §8• §7Conquer'] },
    { id: 'prison', name: 'Prison', cat: 'gamemode', lines: (n) => [`§7§l⛏ ${n} §8§lPRISON`, '§7Mine §8• §7Rank up §8• §7Escape'] },
    { id: 'bedwars', name: 'BedWars', cat: 'gamemode', lines: (n) => [`§c§l${n} §f§lBEDWARS`, '§7Protect your bed §8• §e§lSolo / Duos / Squads'] },
    { id: 'lifesteal', name: 'Lifesteal', cat: 'gamemode', lines: (n) => [`§4§l❤ ${n} §c§lLIFESTEAL §4§l❤`, '§7Kill to gain hearts §8• §7Die to lose them'] },
    { id: 'rp', name: 'Roleplay', cat: 'gamemode', lines: (n) => [`§5§l${n} §8» §d§lROLEPLAY`, '§7Jobs §8• §7Towns §8• §7Your story starts here'] },
    { id: 'creative', name: 'Creative', cat: 'gamemode', lines: (n) => [`§d§l✿ ${n} §f§lCREATIVE §d§l✿`, '§7Free plots §8• §7WorldEdit §8• §7Build contests'] },
    { id: 'hardcore', name: 'Hardcore', cat: 'gamemode', lines: (n) => [`§4§l☠ ${n} §c§lHARDCORE §4§l☠`, '§7One life §8• §7No second chances'] },
    { id: 'anarchy', name: 'Anarchy', cat: 'gamemode', lines: (n) => [`§c§l${n} §8§l» §f§lANARCHY`, '§7No rules §8• §7No resets §8• §7Good luck'] },
    // status
    { id: 'maintenance', name: 'Maintenance', cat: 'status', lines: () => ['§c§l⚠ MAINTENANCE', '§7We will be back soon. §8Thanks for waiting!'] },
    { id: 'whitelist', name: 'Whitelist only', cat: 'status', lines: (n) => [`§6§l${n} §8» §e§lWHITELISTED`, '§7Apply on our Discord to get access'] },
    { id: 'soon', name: 'Opening soon', cat: 'status', lines: (n) => [`§e§l${n} §8» §f§lOPENING SOON`, '§7Follow our Discord for the date'] },
    { id: 'update', name: 'Updating', cat: 'status', lines: () => ['§6§l⟳ UPDATING', '§7New version is being installed §8• §7Back in a few minutes'] },
    { id: 'full', name: 'Server full', cat: 'status', lines: (n) => [`§c§l${n} §8» §4§lFULL`, '§7Try again in a moment or get §6§lVIP §7for a reserved slot'] },
    { id: 'restart', name: 'Restarting', cat: 'status', lines: () => ['§a§l↻ RESTARTING', '§7Daily restart §8• §7Back in 1 minute'] },
    // events & sales
    { id: 'event', name: 'Event', cat: 'event', lines: (n) => [`§d§l★ EVENT ★ §f${n}`, '§e§nDouble XP§r §7this weekend only!'] },
    { id: 'sale', name: 'Store sale', cat: 'event', lines: (n) => [`§6§l${n} §8» §c§l50% SALE`, '§7Ranks & crates §8• §e/buy §8• §7Ends Sunday'] },
    { id: 'giveaway', name: 'Giveaway', cat: 'event', lines: (n) => [`§b§l${n} §f§lGIVEAWAY`, '§7Win §6§lVIP §7on our Discord §8• §7Ends soon'] },
    { id: 'halloween', name: 'Halloween', cat: 'event', lines: (n) => [`§6§l☠ ${n} §0§l☠ §6§lHALLOWEEN`, '§7Spooky event §8• §7Special rewards'] },
    { id: 'christmas', name: 'Christmas', cat: 'event', lines: (n) => [`§c§l❄ ${n} §f§lCHRISTMAS §a§l❄`, '§7Winter event §8• §7Gifts for everyone'] },
    { id: 'tournament', name: 'Tournament', cat: 'event', lines: (n) => [`§e§l${n} §6§lTOURNAMENT`, '§7Sign up with §a/tournament §8• §7Big prizes'] },
    // gradients
    { id: 'g-sunset', name: 'Sunset', cat: 'gradient', hex: true, lines: (n) => [grad(`✦ ${n} ✦`, '#ff512f', '#f9d423', true), '§7Survival §8• §7Friends §8• §7Fun'] },
    { id: 'g-ocean', name: 'Ocean', cat: 'gradient', hex: true, lines: (n) => [grad(`${n} NETWORK`, '#00c6ff', '#0072ff', true), grad('Minigames • Skyblock • Survival', '#7ee8fa', '#80ff72')] },
    { id: 'g-neon', name: 'Neon', cat: 'gradient', hex: true, lines: (n) => [grad(`» ${n} «`, '#f857a6', '#8a5cff', true), grad('The place to be', '#8a5cff', '#00e5ff')] },
    { id: 'g-forest', name: 'Forest', cat: 'gradient', hex: true, lines: (n) => [grad(`${n}`, '#11998e', '#38ef7d', true), '§7Vanilla survival §8| §7Chill community'] },
    { id: 'g-fire', name: 'Fire', cat: 'gradient', hex: true, lines: (n) => [grad(`${n}`, '#f12711', '#f5af19', true), grad('Raid • Claim • Conquer', '#f5af19', '#f12711')] },
    { id: 'g-royal', name: 'Royal', cat: 'gradient', hex: true, lines: (n) => [grad(`♛ ${n} ♛`, '#f6d365', '#fda085', true), grad('Premium experience', '#c9a0ff', '#6a82fb')] },
    { id: 'g-aurora', name: 'Aurora', cat: 'gradient', hex: true, lines: (n) => [grad(`${n}`, '#43e97b', '#38f9d7', true), grad('Join the adventure', '#38f9d7', '#a18cd1')] },
    { id: 'g-candy', name: 'Candy', cat: 'gradient', hex: true, lines: (n) => [grad(`${n} SMP`, '#ff9a9e', '#a18cd1', true), '§7Cute builds §8• §7Cozy vibes'] },
    // minimal
    { id: 'minimal', name: 'Minimal', cat: 'minimal', lines: (n) => [`§f${n}`, '§8a minecraft server'] },
    { id: 'mono', name: 'Monochrome', cat: 'minimal', lines: (n) => [`§f§l${n}`, '§7Survival §8• §71.21'] },
    { id: 'clean', name: 'Clean', cat: 'minimal', lines: (n) => [`§a${n} §8| §7Online`, '§7Join with the server IP only'] },
    { id: 'bar', name: 'Divider', cat: 'minimal', lines: (n) => [`§8§m      §r §f§l${n} §8§m      `, '§7Welcome, traveller'] },
];

/** §x HEX codes to the nearest classic colour (for servers that cannot show HEX). */
const LEGACY: Record<string, string> = {
    '0': '#000000', '1': '#0000AA', '2': '#00AA00', '3': '#00AAAA', '4': '#AA0000', '5': '#AA00AA', '6': '#FFAA00', '7': '#AAAAAA',
    '8': '#555555', '9': '#5555FF', a: '#55FF55', b: '#55FFFF', c: '#FF5555', d: '#FF55FF', e: '#FFFF55', f: '#FFFFFF',
};

export function toLegacy(text: string): string {
    return text.replace(/§x((?:§[0-9a-f]){6})/gi, (_m, g: string) => {
        const col = '#' + g.replace(/§/g, '');
        const [r, gr, b] = rgb(col);
        let best = 'f';
        let dist = Infinity;
        Object.entries(LEGACY).forEach(([code, c]) => {
            const [r2, g2, b2] = rgb(c);
            const d = (r - r2) ** 2 + (gr - g2) ** 2 + (b - b2) ** 2;
            if (d < dist) {
                dist = d;
                best = code;
            }
        });
        return `§${best}`;
    });
}

/* ---- the user's own presets (kept in this browser) ---- */

const KEY = 'nexora-motd-presets';

export interface SavedPreset {
    id: string;
    name: string;
    value: string;
}

export function loadSaved(): SavedPreset[] {
    try {
        const raw = JSON.parse(window.localStorage.getItem(KEY) || '[]');
        return Array.isArray(raw) ? raw.filter((p) => p && typeof p.value === 'string' && typeof p.name === 'string').slice(0, 24) : [];
    } catch {
        return [];
    }
}

export function storeSaved(list: SavedPreset[]): void {
    try {
        window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, 24)));
    } catch {
        /* storage unavailable */
    }
}
