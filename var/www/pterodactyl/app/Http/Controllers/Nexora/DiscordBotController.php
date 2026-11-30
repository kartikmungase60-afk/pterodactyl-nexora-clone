<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\User;
use Pterodactyl\Nexora\Demo;
use Pterodactyl\Nexora\DiscordBot;
use Pterodactyl\Nexora\DiscordBotCommands;
use Pterodactyl\Nexora\NexoraSettings;

/**
 * 1.8.30 Discord Bot addon.
 *
 * The bot (nexora-bot/bot.mjs, key from storage/nexora/discord-bot.key in the X-Nexora-Bot-Key header):
 *   GET  /api/nexora-bot/config        token, presence and the slash commands
 *   POST /api/nexora-bot/heartbeat     "I am online" (every 30 seconds)
 *   POST /api/nexora-bot/interaction   a slash command, button or autocomplete -> the answer for Discord
 *   GET  /api/nexora-bot/tasks         status boards to post / refresh and direct messages to send
 *   POST /api/nexora-bot/tasks         what happened with them
 *
 * Signed-in users (Account -> Overview -> Discord):
 *   GET  /nexora/api/account/discord            link, options, invite link
 *   POST /nexora/api/account/discord/code       a code for "/link code:"
 *   POST /nexora/api/account/discord/confirm    confirm the link from the "/link" button
 *   POST /nexora/api/account/discord/alerts     direct message alerts on / off
 *   POST /nexora/api/account/discord/unlink
 *
 * Root administrators (Theme Editor -> Addons -> Discord Bot):
 *   POST /nexora/api/admin/discord-bot/test | status | restart | invite
 */
class DiscordBotController extends Controller
{
    public function __construct(private NexoraSettings $settings) {}

    /* ------------------------------------------------------------------ the bot */

    public function config(Request $request): JsonResponse
    {
        $this->bot($request);

        return $this->json(DiscordBot::botConfig());
    }

    public function heartbeat(Request $request): JsonResponse
    {
        $this->bot($request);
        DiscordBot::heartbeat((array) $request->json()->all());

        return $this->json(['ok' => true, 'enabled' => DiscordBot::ready(), 'restart' => DiscordBot::restartMark()]);
    }

    public function interaction(Request $request): JsonResponse
    {
        $this->bot($request);
        if (! DiscordBot::ready()) {
            return $this->json(['response' => ['type' => 4, 'data' => ['content' => 'The bot is switched off on the panel.', 'flags' => 64]]]);
        }
        $interaction = $request->json()->all();

        return $this->json(DiscordBotCommands::handle(is_array($interaction) ? $interaction : []));
    }

    public function tasks(Request $request): JsonResponse
    {
        $this->bot($request);
        if (! DiscordBot::ready()) {
            return $this->json(['boards' => [], 'outbox' => []]);
        }

        return $this->json(['boards' => DiscordBot::dueBoards(), 'outbox' => DiscordBot::outbox()]);
    }

    public function report(Request $request): JsonResponse
    {
        $this->bot($request);
        $boards = $request->json('boards');
        $outbox = $request->json('outbox');
        DiscordBot::boardReports(is_array($boards) ? $boards : []);
        DiscordBot::outboxReports(is_array($outbox) ? $outbox : []);

        return $this->json(['ok' => true]);
    }

    private function bot(Request $request): void
    {
        abort_unless(DiscordBot::fromBot($request), 403, 'Wrong bot key.');
    }

    /* ------------------------------------------------------------------ users */

    public function account(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless(DiscordBot::enabled(), 404, 'The Discord bot is not enabled on this panel.');
        $link = DiscordBot::linkOf((int) $user->id);
        $state = DiscordBot::state();
        $token = (string) $request->query('link', '');
        $pending = $token !== '' ? DiscordBot::peekWebLink($token) : null;

        return $this->json([
            'online' => (bool) $state['online'],
            'bot' => is_array($state['user'] ?? null) ? ['name' => (string) ($state['user']['username'] ?? ''), 'avatar' => DiscordBot::avatarUrl((array) $state['user'])] : null,
            'invite' => DiscordBot::inviteUrl(),
            'alertsAllowed' => DiscordBot::on('dbot_dm_alerts', true),
            'boardsAllowed' => DiscordBot::on('dbot_cmd_boards', true),
            'demo' => Demo::isDemoAccount($user),
            'link' => $link === null ? null : [
                'name' => (string) $link->discord_name,
                'avatar' => (string) $link->discord_avatar,
                'id' => (string) $link->discord_id,
                'via' => (string) $link->via,
                'alerts' => (bool) $link->dm_alerts,
                'since' => (string) $link->created_at,
                'boards' => (int) DB::table(DiscordBot::BOARDS)->where('user_id', $user->id)->count(),
            ],
            'pending' => $pending === null ? null : ['name' => DiscordBot::discordName($pending), 'avatar' => DiscordBot::avatarUrl($pending)],
        ]);
    }

    public function code(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless(DiscordBot::enabled(), 404, 'The Discord bot is not enabled on this panel.');
        abort_if(Demo::isDemoAccount($user), 403, 'The demo account can not be linked to Discord.');

        return $this->json(['code' => DiscordBot::newCode((int) $user->id), 'expires' => 600]);
    }

    public function confirm(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless(DiscordBot::enabled(), 404, 'The Discord bot is not enabled on this panel.');
        abort_if(Demo::isDemoAccount($user), 403, 'The demo account can not be linked to Discord.');
        $data = $request->validate(['token' => ['required', 'string', 'size:40']]);
        $discord = DiscordBot::useWebLink((string) $data['token']);
        abort_if($discord === null, 422, 'This link has expired. Run /link in Discord again.');
        DiscordBot::link((int) $user->id, (string) $discord['id'], $discord, 'button');

        return $this->account($request);
    }

    public function alerts(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $data = $request->validate(['enabled' => ['required', 'boolean']]);
        DB::table(DiscordBot::LINKS)->where('user_id', $user->id)->update(['dm_alerts' => (bool) $data['enabled'], 'updated_at' => now()]);

        return $this->account($request);
    }

    public function unlink(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        DiscordBot::unlink((int) $user->id);

        return $this->account($request);
    }

    /* ------------------------------------------------------------------ Theme Editor */

    public function adminTest(Request $request): JsonResponse
    {
        $this->admin($request);
        $token = trim((string) $request->input('dbot_client_secret', ''));
        if ($token === '' || $token === NexoraSettings::MASK) {
            $token = DiscordBot::token();
        }
        $r = DiscordBot::checkToken($token);
        abort_unless($r['ok'], 422, $r['message']);

        return $this->json(['message' => $r['message'] . ' Save the settings; the bot connects within 30 seconds.']);
    }

    public function adminStatus(Request $request): JsonResponse
    {
        $this->admin($request);
        $s = DiscordBot::state();
        if (! DiscordBot::enabled()) {
            return $this->json(['message' => 'The addon is off. Turn it on, paste the token and save.']);
        }
        if (DiscordBot::token() === '') {
            return $this->json(['message' => 'No bot token saved yet.']);
        }
        if (! $s['running']) {
            $how = is_file(DiscordBot::SERVICE_FILE)
                ? 'The nexora-bot service is installed: check it with "systemctl status nexora-bot" (or "nexora bot logs").'
                : (DiscordBot::on('dbot_autostart', true)
                    ? 'Auto Start is on: the panel cron starts it within a minute (the cron must run: php artisan schedule:run). Or run "nexora bot install" on the server for a service.'
                    : 'Start it with "nexora bot install" on the server, or turn on Auto Start.');
            abort(422, 'The bot is not running. ' . $how);
        }
        if (($s['status'] ?? '') === 'error') {
            abort(422, 'The bot runs but Discord refused it: ' . ($s['error'] ?: 'unknown error') . '.');
        }
        if (! $s['online']) {
            return $this->json(['message' => 'The bot is connecting to Discord…']);
        }
        $name = (string) ($s['user']['username'] ?? 'bot');

        return $this->json(['message' => 'Online as ' . $name . ' in ' . (int) $s['guilds'] . ' Discord server' . ((int) $s['guilds'] === 1 ? '' : 's')
            . ', ping ' . (int) $s['ping'] . ' ms' . (! empty($s['version']) ? ', bot ' . $s['version'] : '') . (! empty($s['spawned']) ? ' (started by the panel cron)' : '') . '.']);
    }

    public function adminRestart(Request $request): JsonResponse
    {
        $this->admin($request);
        DiscordBot::requestRestart();

        return $this->json(['message' => 'The bot reconnects within 30 seconds (also registers the commands again).']);
    }

    public function adminInvite(Request $request): JsonResponse
    {
        $this->admin($request);
        $url = DiscordBot::inviteUrl();
        if ($url === '') {
            $r = DiscordBot::checkToken(DiscordBot::token());
            $url = $r['ok'] ? DiscordBot::inviteUrl($r['app'] ?? '') : '';
        }
        abort_if($url === '', 422, 'Save a working token first ("Check Token").');

        return $this->json(['message' => $url, 'url' => $url]);
    }

    private function admin(Request $request): void
    {
        abort_unless((bool) $request->user()?->root_admin, 403);
    }

    private function json(array $data, int $status = 200): JsonResponse
    {
        return new JsonResponse($data, $status, ['Cache-Control' => 'no-store']);
    }
}
