#!/usr/bin/env node
/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 *
 * Nexora Discord Bot (1.8.30, Theme Editor -> Addons -> Discord Bot)
 *
 * The panel's own Discord bot. It keeps the connection to Discord (the bot is "online") and passes every slash
 * command, button and autocomplete to the panel, which checks the permissions of the linked panel account and
 * answers. The bot only delivers. It also keeps the status boards (/statusboard) up to date and sends the
 * direct messages the panel queued (Server Watchdog alerts).
 *
 * No npm packages: Node.js 22 or newer (fetch and WebSocket are built in).
 *
 *   node nexora-bot/bot.mjs              run (the nexora-bot systemd service does this)
 *   node nexora-bot/bot.mjs --spawned    started by the panel cron (Auto Start): stops when the addon is switched off
 *
 * Where things come from:
 *   panel address   NEXORA_PANEL_URL, else nexora-bot/config.json {"panel_url": "..."}, else APP_URL in the panel .env
 *   panel key       storage/nexora/discord-bot.key (made by the panel, readable only by the panel user)
 *   bot token       from the panel (Theme Editor), never stored here
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const VERSION = '1.0.0';
const PROTOCOL = 1;
const API = process.env.NEXORA_DISCORD_API || 'https://discord.com/api/v10';
const PANEL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SPAWNED = process.argv.includes('--spawned');
const KEY_FILE = join(PANEL_DIR, 'storage/nexora/discord-bot.key');
const PID_FILE = join(PANEL_DIR, 'storage/nexora/discord-bot.pid');
const STATE_FILE = join(PANEL_DIR, 'storage/nexora/discord-bot.state.json');
const STARTED = Math.floor(Date.now() / 1000);

if (typeof WebSocket !== 'function' || typeof fetch !== 'function') {
    console.error('The Nexora Discord bot needs Node.js 22 or newer (found ' + process.version + ').');
    process.exit(1);
}

/* ------------------------------------------------------------------ small helpers */

const log = (...a) => console.log(new Date().toISOString(), ...a);
const warn = (...a) => console.warn(new Date().toISOString(), 'WARN', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hash = (v) => createHash('sha1').update(JSON.stringify(v)).digest('hex');

function readJson(file, fallback) {
    try {
        return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
        return fallback;
    }
}

/** APP_URL of the panel .env (quotes removed). */
function appUrl() {
    try {
        const env = readFileSync(join(PANEL_DIR, '.env'), 'utf8');
        const m = env.match(/^\s*APP_URL\s*=\s*(.*)\s*$/m);
        return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
    } catch {
        return '';
    }
}

const local = readJson(join(PANEL_DIR, 'nexora-bot/config.json'), {});
const PANEL = String(process.env.NEXORA_PANEL_URL || local.panel_url || appUrl() || '').replace(/\/+$/, '');
if (!PANEL) {
    console.error('Panel address unknown: APP_URL is missing in ' + join(PANEL_DIR, '.env') + ' (or set NEXORA_PANEL_URL).');
    process.exit(1);
}
if (local.insecure === true) {
    // Only for panels with a self-signed certificate, set by the admin in nexora-bot/config.json.
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
}

let key = '';
function readKey() {
    try {
        key = readFileSync(KEY_FILE, 'utf8').trim();
    } catch {
        key = '';
    }
    return key;
}

/* ------------------------------------------------------------------ one bot at a time */

function otherBot() {
    try {
        const pid = parseInt(readFileSync(PID_FILE, 'utf8'), 10);
        if (!pid || pid === process.pid) return 0;
        const cmd = readFileSync('/proc/' + pid + '/cmdline', 'utf8');
        return cmd.includes('bot.mjs') ? pid : 0;
    } catch {
        return 0;
    }
}

{
    const other = otherBot();
    if (other) {
        if (SPAWNED) {
            log('Another Nexora bot is running (pid ' + other + '), this one stops.');
            process.exit(0);
        }
        // The service takes over from a copy the panel cron started.
        try {
            process.kill(other, 'SIGTERM');
            log('Stopped the bot the panel cron had started (pid ' + other + ').');
        } catch {
            /* gone already */
        }
    }
    try {
        writeFileSync(PID_FILE, String(process.pid));
    } catch (e) {
        warn('Could not write ' + PID_FILE + ': ' + e.message);
    }
}

/* ------------------------------------------------------------------ the panel */

async function panel(method, path, body, timeout = 20000) {
    if (!key) readKey();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    try {
        const r = await fetch(PANEL + path, {
            method,
            signal: ctl.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-Nexora-Bot-Key': key,
                'User-Agent': 'NexoraDiscordBot/' + VERSION,
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        if (r.status === 403) {
            readKey(); // the key file may have been made again
            throw new Error('The panel refused the bot key (403). Is ' + KEY_FILE + ' readable by this user?');
        }
        const text = await r.text();
        let json = null;
        try {
            json = text ? JSON.parse(text) : null;
        } catch {
            throw new Error('The panel answered ' + r.status + ' without JSON (' + text.slice(0, 120).replace(/\s+/g, ' ') + ')');
        }
        if (!r.ok) throw new Error((json && json.message) || 'The panel answered ' + r.status);
        return json;
    } finally {
        clearTimeout(timer);
    }
}

/* ------------------------------------------------------------------ Discord REST */

const buckets = new Map(); // route -> time when it may be used again

async function rest(method, route, body, attempt = 0) {
    const wait = (buckets.get(route) || 0) - Date.now();
    if (wait > 0) await sleep(wait);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15000);
    let r;
    try {
        r = await fetch(API + route, {
            method,
            signal: ctl.signal,
            headers: {
                Authorization: 'Bot ' + config.token,
                'Content-Type': 'application/json',
                'User-Agent': 'DiscordBot (https://pteromarket.com, ' + VERSION + ') NexoraTheme',
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
    } finally {
        clearTimeout(timer);
    }
    if (r.headers.get('x-ratelimit-remaining') === '0') {
        const after = parseFloat(r.headers.get('x-ratelimit-reset-after') || '1');
        buckets.set(route, Date.now() + after * 1000);
    }
    if (r.status === 429 && attempt < 4) {
        const data = await r.json().catch(() => ({}));
        await sleep(Math.ceil((data.retry_after || 1) * 1000) + 50);
        return rest(method, route, body, attempt + 1);
    }
    if (r.status >= 500 && attempt < 2) {
        await sleep(1000 * (attempt + 1));
        return rest(method, route, body, attempt + 1);
    }
    if (r.status === 204) return null;
    const data = await r.json().catch(() => null);
    if (!r.ok) {
        const err = new Error((data && data.message) || 'Discord answered ' + r.status);
        err.status = r.status;
        err.code = data && data.code;
        throw err;
    }
    return data;
}

/* ------------------------------------------------------------------ state */

let config = { enabled: false, token: '', restart: 0, presence: null, commands: [], private: true, boards: true, poll: 15 };
let configLoaded = false;
const bot = {
    status: 'connecting',
    error: '',
    user: null,
    appId: '',
    guilds: new Set(),
    ping: 0,
    ws: null,
    seq: null,
    session: '',
    resumeUrl: '',
    beat: null,
    acked: true,
    sentAt: 0,
    stopped: true,
    fatal: '',
    attempts: 0,
};
const saved = readJson(STATE_FILE, {});

function saveState(patch) {
    Object.assign(saved, patch);
    try {
        writeFileSync(STATE_FILE, JSON.stringify(saved));
    } catch {
        /* not important */
    }
}

/* ------------------------------------------------------------------ gateway */

function send(op, d) {
    if (bot.ws && bot.ws.readyState === WebSocket.OPEN) bot.ws.send(JSON.stringify({ op, d }));
}

function presence() {
    const p = config.presence || { status: 'online', type: 3, text: 'your servers' };
    const activity = p.type === 4 ? { name: 'Custom Status', type: 4, state: p.text } : { name: p.text, type: p.type };
    return { since: null, activities: p.text ? [activity] : [], status: p.status || 'online', afk: false };
}

async function connect(resume = false) {
    if (!config.enabled || !config.token) return;
    bot.stopped = false;
    bot.status = 'connecting';
    let url = resume && bot.resumeUrl ? bot.resumeUrl : '';
    if (!url) {
        try {
            const g = await rest('GET', '/gateway/bot');
            url = g.url;
            if (g.session_start_limit && g.session_start_limit.remaining === 0) {
                const wait = g.session_start_limit.reset_after || 60000;
                warn('Discord session start limit reached, waiting ' + Math.round(wait / 1000) + ' s.');
                await sleep(wait);
            }
        } catch (e) {
            if (e.status === 401) {
                bot.status = 'error';
                bot.fatal = bot.error = 'Discord does not accept the bot token (401). Paste a new token in the Theme Editor.';
                warn(bot.error);
                return;
            }
            warn('Could not reach Discord: ' + e.message);
            return reconnectLater(false);
        }
        resume = false;
    }
    const target = new URL(url);
    target.searchParams.set('v', '10');
    target.searchParams.set('encoding', 'json');
    const ws = new WebSocket(target.toString());
    bot.ws = ws;
    ws.onmessage = (ev) => {
        let msg;
        try {
            msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
        } catch {
            return;
        }
        onGateway(msg, resume).catch((e) => warn('Gateway event failed: ' + e.message));
    };
    ws.onclose = (ev) => onClose(ws, ev.code, ev.reason);
    ws.onerror = (ev) => {
        if (ws.readyState !== WebSocket.OPEN) warn('Gateway connection failed' + (ev && ev.message ? ': ' + ev.message : '') + '.');
    };
}

async function onGateway(msg, resume) {
    if (msg.s != null) bot.seq = msg.s;
    switch (msg.op) {
        case 10: {
            // HELLO
            clearInterval(bot.beat);
            const every = msg.d.heartbeat_interval;
            bot.acked = true;
            setTimeout(() => heartbeat(), Math.floor(every * Math.random()));
            bot.beat = setInterval(() => heartbeat(), every);
            if (resume && bot.session) {
                send(6, { token: config.token, session_id: bot.session, seq: bot.seq });
            } else {
                send(2, {
                    token: config.token,
                    intents: 1, // GUILDS: only to count the Discord servers the bot is in
                    properties: { os: process.platform, browser: 'nexora', device: 'nexora' },
                    presence: presence(),
                });
            }
            return;
        }
        case 11:
            bot.acked = true;
            bot.ping = Date.now() - bot.sentAt;
            return;
        case 1:
            heartbeat(true);
            return;
        case 7:
            // Discord wants a reconnect
            bot.ws && bot.ws.close(4900, 'reconnect');
            return;
        case 9:
            // invalid session
            await sleep(1000 + Math.random() * 4000);
            if (!msg.d) {
                bot.session = '';
                bot.seq = null;
            }
            bot.ws && bot.ws.close(4901, 'invalid session');
            return;
        case 0:
            return dispatch(msg.t, msg.d);
    }
}

function heartbeat(now = false) {
    if (!now && !bot.acked) {
        // no answer to the last heartbeat: the connection is dead
        warn('Heartbeat not answered, reconnecting.');
        bot.ws && bot.ws.close(4902, 'zombie');
        return;
    }
    bot.acked = false;
    bot.sentAt = Date.now();
    send(1, bot.seq);
}

async function dispatch(t, d) {
    switch (t) {
        case 'READY':
            bot.session = d.session_id;
            bot.resumeUrl = d.resume_gateway_url || '';
            bot.user = { id: d.user.id, username: d.user.global_name || d.user.username, avatar: d.user.avatar || '' };
            bot.appId = (d.application && d.application.id) || d.user.id;
            bot.guilds = new Set((d.guilds || []).map((g) => g.id));
            bot.status = 'online';
            bot.error = '';
            bot.fatal = '';
            bot.attempts = 0;
            log('Online as ' + bot.user.username + ' in ' + bot.guilds.size + ' Discord servers.');
            registerCommands().catch((e) => warn('Could not register the slash commands: ' + e.message));
            beat();
            return;
        case 'RESUMED':
            bot.status = 'online';
            bot.attempts = 0;
            log('Connection resumed.');
            return;
        case 'GUILD_CREATE':
            bot.guilds.add(d.id);
            return;
        case 'GUILD_DELETE':
            if (!d.unavailable) bot.guilds.delete(d.id);
            return;
        case 'INTERACTION_CREATE':
            return onInteraction(d);
    }
}

function onClose(ws, code, reason) {
    if (ws !== bot.ws) return;
    clearInterval(bot.beat);
    bot.ws = null;
    if (bot.stopped) return;
    bot.status = 'connecting';
    // Codes after which reconnecting does not help.
    const fatal = { 4004: 'Discord does not accept the bot token (4004). Paste a new token in the Theme Editor.', 4010: 'Invalid shard.', 4011: 'This bot is in too many servers and needs sharding.', 4012: 'Invalid API version.', 4013: 'Invalid intents.', 4014: 'Intents not allowed for this bot.' };
    if (fatal[code]) {
        bot.status = 'error';
        bot.fatal = bot.error = fatal[code];
        warn(bot.error);
        beat();
        return;
    }
    const resumable = ![4007, 4009].includes(code) && Boolean(bot.session);
    if (!resumable) {
        bot.session = '';
        bot.seq = null;
    }
    log('Disconnected (' + code + (reason ? ' ' + reason : '') + '), reconnecting.');
    reconnectLater(resumable);
}

function reconnectLater(resume) {
    const delay = Math.min(60000, 1000 * 2 ** Math.min(bot.attempts++, 6)) + Math.random() * 1000;
    setTimeout(() => {
        if (!bot.ws && config.enabled && !bot.fatal) connect(resume).catch((e) => warn(e.message));
    }, delay);
}

function disconnect(why) {
    bot.stopped = true;
    clearInterval(bot.beat);
    if (bot.ws) {
        try {
            bot.ws.close(1000, why);
        } catch {
            /* closed */
        }
    }
    bot.ws = null;
    bot.session = '';
    bot.seq = null;
    bot.resumeUrl = '';
}

async function registerCommands() {
    if (!bot.appId) return;
    const h = hash({ app: bot.appId, commands: config.commands });
    if (saved.commands === h) return;
    await rest('PUT', '/applications/' + bot.appId + '/commands', config.commands);
    saveState({ commands: h });
    log('Registered ' + config.commands.length + ' slash commands.');
}

/* ------------------------------------------------------------------ interactions */

const ALWAYS_PRIVATE = new Set(['link', 'unlink', 'power', 'console', 'logs', 'backups', 'alerts', 'statusboard', 'help']);

function timeout(promise, ms) {
    let timer;
    return Promise.race([promise, new Promise((_, reject) => (timer = setTimeout(() => reject(new Error('timeout')), ms)))]).finally(() => clearTimeout(timer));
}

async function callback(i, response) {
    await rest('POST', '/interactions/' + i.id + '/' + i.token + '/callback', response);
}

async function onInteraction(i) {
    const asked = panel('POST', '/api/nexora-bot/interaction', i, 25000);
    asked.catch(() => undefined);

    // Autocomplete has to answer within 3 seconds and can not wait.
    if (i.type === 4) {
        let choices = [];
        try {
            const r = await timeout(asked, 2500);
            choices = (r && r.response && r.response.data && r.response.data.choices) || [];
        } catch {
            /* nothing to suggest */
        }
        await callback(i, { type: 8, data: { choices } }).catch(() => undefined);
        return;
    }

    let result = null;
    try {
        result = await timeout(asked, 2300);
    } catch {
        result = null;
    }
    if (result && result.response) {
        try {
            await callback(i, result.response);
        } catch (e) {
            warn('Could not answer an interaction: ' + e.message);
        }
        return after(result);
    }

    // The panel is slow (a node that takes long): tell Discord to wait, then edit the answer in.
    const name = (i.data && i.data.name) || '';
    const hidden = i.type === 3 ? false : config.private || ALWAYS_PRIVATE.has(name);
    try {
        await callback(i, i.type === 3 ? { type: 6 } : { type: 5, data: { flags: hidden ? 64 : 0 } });
    } catch (e) {
        warn('Could not defer an interaction: ' + e.message);
        return;
    }
    try {
        result = await asked;
    } catch (e) {
        warn('The panel did not answer an interaction: ' + e.message);
        result = { response: { type: 4, data: { content: '⚠️ The panel did not answer in time. Try again in a moment.', flags: 64 } } };
    }
    const r = (result && result.response) || {};
    const data = Object.assign({}, r.data || {});
    const app = i.application_id || bot.appId;
    try {
        if (i.type === 3 && r.type === 4) {
            await rest('POST', '/webhooks/' + app + '/' + i.token, data); // a new message under the clicked one
        } else {
            delete data.flags;
            await rest('PATCH', '/webhooks/' + app + '/' + i.token + '/messages/@original', data);
        }
    } catch (e) {
        warn('Could not send a late answer: ' + e.message);
    }
    return after(result);
}

async function after(result) {
    for (const a of (result && result.actions) || []) {
        if (a.type === 'delete_message' && a.channel_id && a.message_id) {
            await rest('DELETE', '/channels/' + a.channel_id + '/messages/' + a.message_id).catch(() => undefined);
        }
    }
    if (result && result.poll) setTimeout(() => tasks().catch(() => undefined), 500);
}

/* ------------------------------------------------------------------ status boards and direct messages */

let tasksRunning = false;

async function tasks() {
    if (tasksRunning || bot.status !== 'online') return;
    tasksRunning = true;
    try {
        const t = await panel('GET', '/api/nexora-bot/tasks');
        const report = { boards: [], outbox: [] };
        for (const b of (t && t.boards) || []) {
            try {
                if (b.message_id) {
                    try {
                        await rest('PATCH', '/channels/' + b.channel_id + '/messages/' + b.message_id, b.payload);
                        report.boards.push({ id: b.id });
                    } catch (e) {
                        if (e.code === 10008) {
                            // the message was deleted by somebody: the board is removed
                            report.boards.push({ id: b.id, gone: true });
                        } else throw e;
                    }
                } else {
                    const m = await rest('POST', '/channels/' + b.channel_id + '/messages', b.payload);
                    report.boards.push({ id: b.id, message_id: m.id });
                }
            } catch (e) {
                const gone = [10003, 10004].includes(e.code) || e.status === 404;
                report.boards.push(gone ? { id: b.id, gone: true } : { id: b.id, failed: true });
                if (!gone) warn('Status board ' + b.id + ': ' + e.message);
            }
            await sleep(250);
        }
        for (const m of (t && t.outbox) || []) {
            try {
                if (m.kind === 'dm') {
                    const ch = await rest('POST', '/users/@me/channels', { recipient_id: m.target });
                    await rest('POST', '/channels/' + ch.id + '/messages', m.payload);
                } else {
                    await rest('POST', '/channels/' + m.target + '/messages', m.payload);
                }
                report.outbox.push({ id: m.id, ok: true });
            } catch (e) {
                // 50007: the user does not accept direct messages from this bot
                report.outbox.push(e.code === 50007 || e.code === 10013 || e.code === 10003 ? { id: m.id, gone: true } : { id: m.id });
            }
            await sleep(250);
        }
        if (report.boards.length || report.outbox.length) await panel('POST', '/api/nexora-bot/tasks', report);
    } catch (e) {
        warn('Tasks: ' + e.message);
    } finally {
        tasksRunning = false;
    }
}

/* ------------------------------------------------------------------ config and heartbeat */

async function beat() {
    try {
        await panel('POST', '/api/nexora-bot/heartbeat', {
            status: !config.enabled ? 'disabled' : bot.fatal ? 'error' : bot.status,
            error: bot.error,
            user: bot.user,
            application_id: bot.appId,
            guilds: bot.guilds.size,
            ping: bot.ping,
            version: VERSION,
            pid: process.pid,
            spawned: SPAWNED,
            since: STARTED,
        });
    } catch (e) {
        warn('Heartbeat: ' + e.message);
    }
}

async function loadConfig() {
    let next;
    try {
        next = await panel('GET', '/api/nexora-bot/config');
    } catch (e) {
        warn('Config: ' + e.message);
        return;
    }
    if (!next || typeof next !== 'object') return;
    if (next.protocol && next.protocol > PROTOCOL) warn('The panel is newer than this bot: update the theme files (nexora-bot/bot.mjs).');
    const prev = config;
    const first = !configLoaded;
    configLoaded = true;
    config = next;

    if (!next.enabled) {
        if (!bot.stopped || bot.ws) {
            log('The Discord bot is switched off on the panel, disconnecting.');
            disconnect('disabled');
        }
        bot.status = 'disabled';
        if (SPAWNED) {
            await beat();
            log('Stopping (started by the panel cron, the addon is off).');
            process.exit(0);
        }
        return;
    }
    const tokenChanged = prev.token !== next.token;
    const restart = !first && prev.restart !== next.restart;
    if (tokenChanged || restart) {
        if (tokenChanged && prev.token) log('New bot token, reconnecting.');
        if (restart) {
            log('Reconnect asked from the panel.');
            saveState({ commands: '' });
        }
        bot.fatal = '';
        bot.error = '';
        disconnect('reconnect');
        await sleep(500);
        return connect(false);
    }
    if (bot.stopped && !bot.ws) {
        bot.fatal = '';
        return connect(false);
    }
    if (hash(prev.presence) !== hash(next.presence)) send(3, presence());
    if (bot.status === 'online' && hash(prev.commands) !== hash(next.commands)) {
        registerCommands().catch((e) => warn('Could not register the slash commands: ' + e.message));
    }
}

/* ------------------------------------------------------------------ run */

process.on('unhandledRejection', (e) => warn('Unhandled: ' + (e && e.message ? e.message : e)));
process.on('uncaughtException', (e) => warn('Uncaught: ' + (e && e.stack ? e.stack : e)));
for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, () => {
        log('Stopping (' + sig + ').');
        disconnect('shutdown');
        try {
            if (existsSync(PID_FILE) && readFileSync(PID_FILE, 'utf8').trim() === String(process.pid)) writeFileSync(PID_FILE, '');
        } catch {
            /* ignore */
        }
        setTimeout(() => process.exit(0), 300);
    });
}

log('Nexora Discord bot ' + VERSION + ' · panel ' + PANEL + (SPAWNED ? ' · started by the panel cron' : ''));
if (!readKey()) warn('No key in ' + KEY_FILE + ' yet: the panel makes it on the first request ("php artisan nexora:discord-bot key").');

(async function main() {
    for (;;) {
        await loadConfig().catch((e) => warn(e.message));
        await beat();
        await sleep(Math.max(10, Math.min(60, (config.poll || 15) * 2)) * 1000 / 2);
        await tasks().catch(() => undefined);
        await sleep(Math.max(10, Math.min(60, (config.poll || 15) * 2)) * 1000 / 2);
        await tasks().catch(() => undefined);
    }
})();
