# Nexora Discord Bot

The panel's own Discord bot (Theme Editor → Addons → Discord Bot). Part of the Nexora theme, no npm packages, Node.js 22+.

## Running

- **Service (recommended):** the installer sets up `nexora-bot` (systemd) as the panel user. It stays idle until the addon is switched on.
  - `nexora bot status` · `nexora bot restart` · `nexora bot logs` · `nexora bot install` · `nexora bot remove`
- **Without the service:** with *Auto Start* on, the panel cron (`php artisan schedule:run`) starts the bot within a minute and again after a reboot. Log: `storage/logs/nexora-bot.log`.

## How it works

The bot only keeps the connection to Discord. Every slash command, button and autocomplete is sent to the panel
(`/api/nexora-bot/interaction`), which checks the permissions of the linked panel account and answers. The key in
`storage/nexora/discord-bot.key` (readable only by the panel user) proves to the panel that the request comes from the bot.

## Options

`nexora-bot/config.json` (optional):

```json
{ "panel_url": "https://panel.example.com" }
```

- `panel_url` – the panel address the bot calls (default: `APP_URL` of the panel `.env`, or the `NEXORA_PANEL_URL` environment variable).
- `insecure` – `true` only for a panel with a self-signed certificate.
