<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:861673fd09
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Pterodactyl\Models\Server;
use RuntimeException;
use Throwable;

/**
 * Rust wipes: the wipe itself (used by the Wipe now button and by the schedules) and the
 * wipe schedules of the Rust Wipes addon (Theme Editor → Addons → Rust Wipes).
 *
 * A schedule runs from the panel's cron (Scheduler, every minute):
 *   idle      the wipe is coming: the players are warned in chat at the chosen minutes before it
 *   stopping  it is time: the server saves and stops (killed after 5 minutes if it hangs)
 *   wiping    the server is offline: the files are removed, the seed is set, the server starts again
 */
final class RustWipes
{
    public const string TABLE = 'nexora_rust_wipes';

    public const array TYPES = ['map', 'blueprints', 'full'];

    public const array FREQUENCIES = ['daily', 'weekly', 'biweekly', 'monthly'];

    public const array SEEDS = ['keep', 'random', 'custom'];

    /** Schedules per server. */
    public const int MAX = 6;

    /** Files a wipe removes from server/<identity>/. */
    public const array PATTERNS = [
        'map' => ['/\.map$/i', '/\.sav(\.\d+)?$/i', '/^player\.states\..*\.db(-wal|-shm|-journal)?$/i'],
        'blueprints' => ['/^player\.blueprints\..*\.db(-wal|-shm|-journal)?$/i'],
        'full' => [
            '/\.map$/i', '/\.sav(\.\d+)?$/i', '/^player\.states\..*\.db(-wal|-shm|-journal)?$/i', '/^player\.blueprints\..*\.db(-wal|-shm|-journal)?$/i',
            '/^player\.(deaths|identities|tokens)\..*\.db(-wal|-shm|-journal)?$/i', '/^sv\.files\..*\.db(-wal|-shm|-journal)?$/i',
        ],
    ];

    public const string DEFAULT_MESSAGE = '<color=#f97316>[Wipe]</color> {type} in {minutes}. Get ready!';

    /** Save folder name: +server.identity "rust" in the startup command. */
    public static function identity(Server $server): string
    {
        $startup = (string) ($server->startup ?? '');
        if (preg_match('/\+server\.identity\s+"?([A-Za-z0-9_.\-]{1,64})"?/', $startup, $m) && ! str_contains($m[1], '..')) {
            return $m[1];
        }

        return 'rust';
    }

    /** @return array{id: int, name: string, value: string}|null the WORLD_SEED variable of the egg */
    public static function seedVariable(Server $server): ?array
    {
        try {
            $row = DB::table('egg_variables')->where('egg_id', $server->egg_id)->whereIn('env_variable', ['WORLD_SEED', 'SEED'])->first();
        } catch (Throwable) {
            return null;
        }
        if ($row === null) {
            return null;
        }
        $value = DB::table('server_variables')->where('server_id', $server->id)->where('variable_id', $row->id)->value('variable_value');

        return ['id' => (int) $row->id, 'name' => (string) $row->env_variable, 'value' => (string) ($value ?? $row->default_value ?? '')];
    }

    /**
     * Removes the files of a wipe and sets the new seed. The server must be offline.
     *
     * @return array{removed: list<string>, seed: string|null}
     */
    public static function perform(Server $server, WingsFiles $files, string $type, string $seedMode = 'keep', ?string $seedValue = null): array
    {
        if (! in_array($type, self::TYPES, true)) {
            throw new RuntimeException('Unknown wipe type.');
        }
        $dir = '/server/' . self::identity($server);
        $remove = [];
        foreach ($files->list($dir) as $item) {
            if (! $item['file']) {
                continue;
            }
            foreach (self::PATTERNS[$type] as $pattern) {
                if (preg_match($pattern, $item['name'])) {
                    $remove[] = $item['name'];
                    break;
                }
            }
        }
        foreach (array_chunk($remove, 50) as $chunk) {
            $files->delete($dir, $chunk);
        }

        $seed = null;
        if ($seedMode !== 'keep' && $type !== 'blueprints') {
            $variable = self::seedVariable($server);
            if ($variable !== null) {
                $seed = $seedMode === 'random' ? (string) random_int(1, 2147483646) : (string) min(2147483646, max(0, (int) ($seedValue ?? '0')));
                DB::table('server_variables')->updateOrInsert(
                    ['server_id' => $server->id, 'variable_id' => $variable['id']],
                    ['variable_value' => $seed, 'updated_at' => now(), 'created_at' => now()]
                );
            }
        }

        return ['removed' => $remove, 'seed' => $seed];
    }

    /* ------------------------------------------------------------------ schedules */

    public static function label(string $type): string
    {
        return match ($type) {
            'blueprints' => 'Blueprint wipe',
            'full' => 'Full wipe',
            default => 'Map wipe',
        };
    }

    /** @return list<int> warning minutes, largest first */
    public static function warnings(string $value): array
    {
        $out = [];
        foreach (preg_split('/[\s,;]+/', $value) ?: [] as $part) {
            $n = (int) $part;
            if ($n >= 1 && $n <= 1440 && ! in_array($n, $out, true)) {
                $out[] = $n;
            }
        }
        rsort($out);

        return array_slice($out, 0, 8);
    }

    public static function timezone(string $tz): string
    {
        try {
            new \DateTimeZone($tz);

            return $tz;
        } catch (Throwable) {
            return 'UTC';
        }
    }

    /**
     * The first run of a schedule after $after (UTC).
     *
     * @param object|array<string, mixed> $row  frequency, weekday, hour, minute, timezone and (for biweekly) next_run_at
     */
    public static function nextRun(object|array $row, ?CarbonImmutable $after = null, ?CarbonImmutable $previous = null): CarbonImmutable
    {
        $row = (object) $row;
        $tz = self::timezone((string) ($row->timezone ?? 'UTC'));
        $after = ($after ?? CarbonImmutable::now())->setTimezone($tz);
        $hour = max(0, min(23, (int) ($row->hour ?? 19)));
        $minute = max(0, min(59, (int) ($row->minute ?? 0)));
        $weekday = max(0, min(6, (int) ($row->weekday ?? 4)));
        $frequency = in_array($row->frequency ?? '', self::FREQUENCIES, true) ? (string) $row->frequency : 'weekly';

        switch ($frequency) {
            case 'daily':
                $at = $after->setTime($hour, $minute);
                if ($at <= $after) {
                    $at = $at->addDay()->setTime($hour, $minute);
                }

                return $at->utc();

            case 'monthly':
                for ($m = 0; $m < 3; $m++) {
                    $at = self::firstWeekday($after->startOfMonth()->addMonthsNoOverflow($m), $weekday)->setTime($hour, $minute);
                    if ($at > $after) {
                        return $at->utc();
                    }
                }

                return self::firstWeekday($after->startOfMonth()->addMonthsNoOverflow(3), $weekday)->setTime($hour, $minute)->utc();

            case 'biweekly':
                if ($previous !== null) {
                    $at = $previous->setTimezone($tz)->setTime($hour, $minute);
                    for ($i = 0; $i < 60 && $at <= $after; $i++) {
                        $at = $at->addWeeks(2)->setTime($hour, $minute);
                    }

                    return $at->utc();
                }
                // first run: like weekly
                // no break
            default:
                $at = $after->setTime($hour, $minute);
                $diff = ($weekday - (int) $at->dayOfWeek + 7) % 7;
                $at = $at->addDays($diff)->setTime($hour, $minute);
                if ($at <= $after) {
                    $at = $at->addWeek()->setTime($hour, $minute);
                }

                return $at->utc();
        }
    }

    /** A time as the database stores it (the panel's time zone). */
    public static function db(?CarbonImmutable $at): ?string
    {
        return $at?->setTimezone((string) config('app.timezone', 'UTC'))->format('Y-m-d H:i:s');
    }

    /** A time from the database (stored in the panel's time zone). */
    public static function parse(mixed $value): ?CarbonImmutable
    {
        if ($value === null || $value === '') {
            return null;
        }

        return CarbonImmutable::parse((string) $value, (string) config('app.timezone', 'UTC'));
    }

    private static function firstWeekday(CarbonImmutable $monthStart, int $weekday): CarbonImmutable
    {
        $diff = ($weekday - (int) $monthStart->dayOfWeek + 7) % 7;

        return $monthStart->addDays($diff);
    }

    /** "in 1 hour", "in 10 minutes", "in 1 minute", "now" */
    public static function minutesText(int $minutes): string
    {
        if ($minutes <= 0) {
            return 'now';
        }
        if ($minutes >= 60 && $minutes % 60 === 0) {
            $h = intdiv($minutes, 60);

            return $h . ' hour' . ($h === 1 ? '' : 's');
        }

        return $minutes . ' minute' . ($minutes === 1 ? '' : 's');
    }

    /** Runs every minute from the panel's cron. */
    public static function tick(): void
    {
        try {
            $settings = app(NexoraSettings::class);
            if (! $settings->bool('rust_wipe') || $settings->get('rust_wipe_schedules', '1') === '0') {
                return;
            }
            $now = CarbonImmutable::now();
            $rows = DB::table(self::TABLE)
                ->where('enabled', true)
                ->where(function ($q) use ($now): void {
                    $q->where('phase', '!=', 'idle')->orWhere('next_run_at', '<=', self::db($now->addMinutes(1441)));
                })
                ->orderBy('next_run_at')
                ->limit(100)
                ->get();
        } catch (Throwable) {
            return; // table missing before the migration ran
        }

        foreach ($rows as $row) {
            try {
                self::step($row, $settings, $now);
            } catch (Throwable $e) {
                Log::warning('Nexora Rust wipe schedule #' . $row->id . ': ' . $e->getMessage());
                self::finish($row, 'failed', mb_substr($e->getMessage(), 0, 250));
            }
        }
    }

    private static function step(object $row, NexoraSettings $settings, CarbonImmutable $now): void
    {
        /** @var Server|null $server */
        $server = Server::query()->find($row->server_id);
        if ($server === null) {
            DB::table(self::TABLE)->where('id', $row->id)->delete();

            return;
        }
        if (! $settings->rustWipesFor((int) $server->egg_id)) {
            return;
        }
        if ($row->next_run_at === null) {
            DB::table(self::TABLE)->where('id', $row->id)->update(['next_run_at' => self::db(self::nextRun($row, $now)), 'updated_at' => now()]);

            return;
        }
        $due = self::parse($row->next_run_at);
        $files = new WingsFiles($server);

        if ($row->phase === 'idle') {
            if (in_array(\Pterodactyl\Nexora\ServerStatus::of($server), ['suspended', 'installing', 'install_failed', 'restoring_backup'], true)) {
                if ($now >= $due) {
                    self::finish($row, 'skipped', 'The server was ' . str_replace('_', ' ', \Pterodactyl\Nexora\ServerStatus::of($server)) . '.');
                }

                return;
            }
            if ($now < $due) {
                self::warn($row, $files, $due, $now);

                return;
            }
            // Missed by more than an hour (panel cron was down): skip to the next one instead of wiping late.
            if ($now->diffInMinutes($due, true) > 60) {
                self::finish($row, 'skipped', 'The panel\'s cron did not run at the wipe time.');

                return;
            }
            $state = $files->state();
            DB::table(self::TABLE)->where('id', $row->id)->update(['phase' => 'stopping', 'phase_at' => self::db($now), 'updated_at' => now()]);
            if (in_array($state, ['running', 'starting'], true)) {
                try {
                    $files->command('say ' . self::chat($row, 0));
                    $files->command('server.save');
                } catch (Throwable) {
                    // chat is best effort
                }
                $files->power('stop');

                return;
            }
            $row->phase = 'stopping';
            $row->phase_at = self::db($now);
        }

        if ($row->phase === 'stopping' || $row->phase === 'killing') {
            $state = $files->state();
            if ($state !== 'offline') {
                $since = self::parse($row->phase_at) ?? $now;
                $waited = $now->diffInMinutes($since, true);
                if ($row->phase === 'stopping' && $waited >= 5 && $state !== 'unknown') {
                    $files->power('kill');
                    DB::table(self::TABLE)->where('id', $row->id)->update(['phase' => 'killing', 'updated_at' => now()]);
                } elseif ($waited >= 15) {
                    throw new RuntimeException('The server did not stop in 15 minutes, the wipe was cancelled.');
                }

                return;
            }

            DB::table(self::TABLE)->where('id', $row->id)->update(['phase' => 'wiping', 'phase_at' => self::db($now), 'updated_at' => now()]);
            $result = self::perform($server, $files, (string) $row->type, (string) $row->seed_mode, $row->seed_value !== null ? (string) $row->seed_value : null);
            $started = false;
            if ((bool) $row->start_after) {
                try {
                    $files->power('start');
                    $started = true;
                } catch (Throwable) {
                    $started = false;
                }
            }
            self::log($server, (string) $row->type, count($result['removed']), $result['seed'], (int) $row->id);
            self::finish($row, 'ok', count($result['removed']) . ' files removed' . ($result['seed'] ? ', new seed ' . $result['seed'] : '') . ($started ? ', server started' : '') . '.');

            return;
        }

        if ($row->phase === 'wiping') {
            // A wipe that broke off half way (cron killed): run it again, removing files twice is harmless.
            $row->phase = 'stopping';
            self::step($row, $settings, $now);
        }
    }

    /** Chat warning at the chosen minutes before the wipe. */
    private static function warn(object $row, WingsFiles $files, CarbonImmutable $due, CarbonImmutable $now): void
    {
        $left = (int) ceil(($due->getTimestamp() - $now->getTimestamp()) / 60);
        $warned = array_filter(array_map('intval', explode(',', (string) $row->warned)));
        $pending = array_values(array_filter(self::warnings((string) $row->warn), static fn (int $m): bool => $m >= $left && ! in_array($m, $warned, true)));
        if ($pending === []) {
            return;
        }
        // Only the newest warning is said (after a pause of the cron the older ones are not repeated).
        $minutes = min($pending);
        DB::table(self::TABLE)->where('id', $row->id)->update(['warned' => implode(',', array_merge($warned, $pending)), 'updated_at' => now()]);
        if (! in_array($files->state(), ['running'], true)) {
            return;
        }
        try {
            $files->command('say ' . self::chat($row, min($minutes, max(1, $left))));
        } catch (Throwable) {
            // the server may be stopping
        }
    }

    private static function chat(object $row, int $minutes): string
    {
        $text = trim((string) $row->message) !== '' ? (string) $row->message : self::DEFAULT_MESSAGE;
        $text = strtr($text, [
            '{type}' => self::label((string) $row->type),
            '{minutes}' => $minutes > 0 ? 'in ' . self::minutesText($minutes) : 'now',
            '{name}' => (string) $row->name,
        ]);
        // A leftover "in in" when the text already says "in {minutes}".
        $text = str_replace(['in in ', 'in now'], ['in ', 'now'], $text);
        $text = str_replace(['"', "\n", "\r"], ["'", ' ', ' '], $text);

        return '"' . mb_substr($text, 0, 240) . '"';
    }

    private static function finish(object $row, string $status, string $message): void
    {
        $now = CarbonImmutable::now();
        $previous = self::parse($row->next_run_at);
        DB::table(self::TABLE)->where('id', $row->id)->update([
            'phase' => 'idle',
            'phase_at' => null,
            'warned' => '',
            'last_run_at' => self::db($now),
            'last_status' => $status,
            'last_message' => mb_substr($message, 0, 255),
            'next_run_at' => self::db(self::nextRun($row, $now, $previous)),
            'updated_at' => now(),
        ]);
    }

    private static function log(Server $server, string $type, int $files, ?string $seed, int $schedule): void
    {
        try {
            if (class_exists('\Pterodactyl\Facades\Activity')) {
                \Pterodactyl\Facades\Activity::event('server:rust.wipe')->subject($server)
                    ->property(['nexora' => 'rust-wipes', 'type' => $type, 'files' => $files, 'seed' => $seed, 'schedule' => $schedule])->log();
            }
        } catch (Throwable) {
            // activity is best effort
        }
    }
}
