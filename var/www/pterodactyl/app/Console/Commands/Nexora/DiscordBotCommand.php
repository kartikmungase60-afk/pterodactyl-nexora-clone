<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:6a71f8fe8f
 */

declare(strict_types=1);

namespace Pterodactyl\Console\Commands\Nexora;

use Illuminate\Console\Command;
use Pterodactyl\Nexora\DiscordBot;

/**
 * 1.8.30 Discord Bot addon.
 *
 * php artisan nexora:discord-bot            status of the bot (what it reported last)
 * php artisan nexora:discord-bot key        makes the key file the bot reads (storage/nexora/discord-bot.key)
 * php artisan nexora:discord-bot restart    asks the running bot to reconnect and register the commands again
 *
 * Used by the installer and by "nexora bot ...".
 */
class DiscordBotCommand extends Command
{
    protected $signature = 'nexora:discord-bot {action=status : status | key | restart}';

    protected $description = 'Nexora theme: status of the Discord bot, its key file, or reconnect it.';

    public function handle(): int
    {
        $action = (string) $this->argument('action');
        if ($action === 'key') {
            DiscordBot::key();
            $this->line(DiscordBot::keyPath());

            return self::SUCCESS;
        }
        if ($action === 'restart') {
            DiscordBot::requestRestart();
            $this->info('The bot reconnects within 30 seconds.');

            return self::SUCCESS;
        }

        $s = DiscordBot::state();
        $this->line('Addon:     ' . (DiscordBot::enabled() ? 'on' : 'off') . (DiscordBot::token() === '' ? ' (no token saved)' : ''));
        $this->line('Service:   ' . (is_file(DiscordBot::SERVICE_FILE) ? 'installed (systemctl status nexora-bot)' : 'not installed' . (DiscordBot::on('dbot_autostart', true) ? ', Auto Start by the panel cron' : '')));
        if (! $s['running']) {
            $this->warn('Bot:       not running (no report in the last 90 seconds)');

            return self::SUCCESS;
        }
        $this->line('Bot:       ' . ($s['online'] ? 'online' : (string) ($s['status'] ?? 'unknown')) . (! empty($s['error']) ? ' - ' . $s['error'] : ''));
        if (is_array($s['user'] ?? null)) {
            $this->line('Account:   ' . ($s['user']['username'] ?? '') . ' (' . ($s['user']['id'] ?? '') . ')');
        }
        $this->line('Servers:   ' . (int) ($s['guilds'] ?? 0) . ' Discord servers, ping ' . (int) ($s['ping'] ?? 0) . ' ms, version ' . ($s['version'] ?? '?') . ', pid ' . (int) ($s['pid'] ?? 0));
        if (DiscordBot::inviteUrl() !== '') {
            $this->line('Invite:    ' . DiscordBot::inviteUrl());
        }

        return self::SUCCESS;
    }
}
