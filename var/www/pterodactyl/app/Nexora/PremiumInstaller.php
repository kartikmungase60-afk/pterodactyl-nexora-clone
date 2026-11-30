<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 * Modifying, removing or bypassing the license system or these notices violates the license.
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;
use ZipArchive;

/**
 * 1.8.43 "Upload Addon": installs a premium addon package (.zip) from the admin area.
 *
 * The zip is read entry by entry; nothing is extracted with ZipArchive::extractTo, so no path can leave the target
 * folder. Rules:
 *   - at most 30 MB upload, 3000 entries, 120 MB unpacked, 25 MB per file;
 *   - paths: letters, digits, space . _ - / only, no "..", no absolute paths, no hidden files except the zip junk
 *     that is skipped (__MACOSX, .DS_Store);
 *   - only source, asset and text file types (no .phar, .htaccess, shell scripts, binaries);
 *   - every folder with an addon.json is one addon (a bundle zip may hold several);
 *   - each addon must carry a valid Pteromarket seal for THIS panel and the theme license must be active.
 * The new folder is written next to the old one and swapped in at the end; the old copy is kept as a backup in
 * storage/nexora/premium/backup until the next update of that addon.
 */
final class PremiumInstaller
{
    public const int MAX_UPLOAD = 30 * 1024 * 1024;

    private const int MAX_ENTRIES = 3000;

    private const int MAX_TOTAL = 120 * 1024 * 1024;

    private const int MAX_FILE = 25 * 1024 * 1024;

    private const array TYPES = [
        'php', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'css', 'scss', 'json', 'txt', 'md', 'map', 'html', 'svg',
        'png', 'jpg', 'jpeg', 'webp', 'gif', 'ico', 'avif', 'woff', 'woff2', 'ttf', 'otf', 'csv', 'yml', 'yaml',
    ];

    /** Files without an extension that may come along. */
    private const array PLAIN = ['LICENSE', 'README', 'CHANGELOG', 'NOTICE'];

    /**
     * Installs every addon in the zip.
     *
     * @return list<array{id: string, name: string, version: string, updated: bool}>
     */
    public static function install(string $zipFile): array
    {
        if (! class_exists(ZipArchive::class)) {
            throw new RuntimeException('The PHP zip extension is missing on this panel (apt install php-zip).');
        }
        if (! Premium::themeLicensed()) {
            throw new RuntimeException('The Nexora license of this panel is not active. Premium addons run while the theme license is active.');
        }
        if (! is_file($zipFile) || filesize($zipFile) > self::MAX_UPLOAD) {
            throw new RuntimeException('The file is too big (30 MB at most).');
        }

        $zip = new ZipArchive();
        if ($zip->open($zipFile, ZipArchive::RDONLY) !== true) {
            throw new RuntimeException('This is not a valid .zip file.');
        }

        $lock = Cache::lock('nexora:premium:install', 120);
        if (! $lock->get()) {
            $zip->close();
            throw new RuntimeException('Another addon is being installed right now. Try again in a moment.');
        }

        $work = storage_path('nexora/premium/tmp-' . Str::lower(Str::random(10)));
        $open = true;
        try {
            $entries = self::entries($zip);
            $roots = self::roots($entries);
            if ($roots === []) {
                throw new RuntimeException('No addon.json was found in this zip. Upload the addon package you received from Pteromarket.');
            }
            self::extract($zip, $entries, $work);
            $zip->close();
            $open = false;

            // Check every addon first, install only when all of them are fine.
            $plan = [];
            foreach ($roots as $root) {
                $dir = $work . '/files' . ($root === '' ? '' : '/' . $root);
                $plan[] = self::check($dir);
            }
            $ids = array_column($plan, 'id');
            if (count($ids) !== count(array_unique($ids))) {
                throw new RuntimeException('The zip holds the same addon twice.');
            }

            $done = [];
            foreach ($plan as $p) {
                $done[] = self::place($p);
            }
            Premium::forget();
            self::refreshRoutes();

            return $done;
        } finally {
            if ($open) {
                try {
                    $zip->close();
                } catch (Throwable) {
                }
            }
            self::remove($work);
            $lock->release();
        }
    }

    /** Removes an installed addon (kept as a backup; its saved data in storage/nexora/addons stays). */
    public static function uninstall(string $id): void
    {
        if (! preg_match('/^[a-z][a-z0-9-]{1,30}$/', $id)) {
            throw new RuntimeException('Unknown addon.');
        }
        $target = Premium::dir() . '/' . $id;
        if (! is_dir($target)) {
            throw new RuntimeException('This addon is not installed.');
        }
        self::backup($id, $target);
        Premium::setDisabled($id, false);
        Premium::forget();
        self::refreshRoutes();
    }

    /* ------------------------------------------------------------------ steps */

    /**
     * Checked list of the zip's files: path => [index, size].
     *
     * @return array<string, array{0: int, 1: int}>
     */
    private static function entries(ZipArchive $zip): array
    {
        if ($zip->numFiles < 1 || $zip->numFiles > self::MAX_ENTRIES) {
            throw new RuntimeException('The zip is empty or has too many files.');
        }
        $out = [];
        $total = 0;
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $stat = $zip->statIndex($i, ZipArchive::FL_UNCHANGED);
            if (! is_array($stat)) {
                throw new RuntimeException('The zip could not be read.');
            }
            $name = (string) $stat['name'];
            if (str_contains($name, '\\') || str_contains($name, "\0")) {
                throw new RuntimeException('The zip contains an invalid path: ' . self::show($name));
            }
            if (str_ends_with($name, '/')) {
                continue; // folders are created from the file paths
            }
            if (preg_match('#(^|/)(__MACOSX|\.DS_Store|Thumbs\.db)(/|$)#', $name) || preg_match('#(^|/)node_modules/#', $name)) {
                continue;
            }
            if (str_starts_with($name, '/') || preg_match('#(^|/)\.\.?(/|$)#', $name) || ! preg_match('#^[A-Za-z0-9 ._\-/]{1,240}$#', $name) || preg_match('#(^|/)\.#', $name) || str_contains($name, '//')) {
                throw new RuntimeException('The zip contains a path that is not allowed: ' . self::show($name));
            }
            $base = basename($name);
            $ext = strtolower(pathinfo($base, PATHINFO_EXTENSION));
            if (! ($ext === '' ? in_array(strtoupper($base), self::PLAIN, true) : in_array($ext, self::TYPES, true))) {
                throw new RuntimeException('The zip contains a file type that is not allowed: ' . self::show($name));
            }
            // Symbolic links (unix mode in the external attributes) are refused.
            if ($zip->getExternalAttributesIndex($i, $opsys, $attr) && $opsys === ZipArchive::OPSYS_UNIX && (($attr >> 16) & 0170000) === 0120000) {
                throw new RuntimeException('The zip contains a link, which is not allowed: ' . self::show($name));
            }
            $size = (int) $stat['size'];
            if ($size > self::MAX_FILE) {
                throw new RuntimeException('A file in the zip is too big: ' . self::show($name));
            }
            $total += $size;
            if ($total > self::MAX_TOTAL) {
                throw new RuntimeException('The zip is too big when unpacked.');
            }
            $out[$name] = [$i, $size];
        }

        return $out;
    }

    /**
     * Folders (relative, '' = zip root) that hold an addon.json, at most three levels deep.
     *
     * @param  array<string, array{0: int, 1: int}>  $entries
     * @return list<string>
     */
    private static function roots(array $entries): array
    {
        $roots = [];
        foreach (array_keys($entries) as $name) {
            if (basename($name) === 'addon.json' && substr_count($name, '/') <= 3) {
                $roots[] = dirname($name) === '.' ? '' : dirname($name);
            }
        }
        sort($roots);
        // An addon inside another addon's folder is part of that addon (e.g. a copy in its source folder).
        $roots = array_values(array_filter($roots, static function (string $r) use ($roots): bool {
            foreach ($roots as $o) {
                if ($o !== $r && ($o === '' || str_starts_with($r, $o . '/'))) {
                    return false;
                }
            }

            return true;
        }));

        return $roots;
    }

    /** @param array<string, array{0: int, 1: int}> $entries */
    private static function extract(ZipArchive $zip, array $entries, string $work): void
    {
        $base = $work . '/files';
        if (! @mkdir($base, 0750, true) && ! is_dir($base)) {
            throw new RuntimeException('The panel cannot write to ' . storage_path('nexora/premium') . '.');
        }
        foreach ($entries as $name => [$index, $size]) {
            $dest = $base . '/' . $name;
            $dir = dirname($dest);
            if (! is_dir($dir) && ! @mkdir($dir, 0750, true) && ! is_dir($dir)) {
                throw new RuntimeException('A folder of the addon could not be created.');
            }
            $in = $zip->getStream($name);
            if ($in === false) {
                throw new RuntimeException('A file in the zip could not be read: ' . self::show($name));
            }
            $out = fopen($dest, 'xb');
            if ($out === false) {
                fclose($in);
                throw new RuntimeException('A file of the addon could not be written.');
            }
            $written = 0;
            try {
                while (! feof($in)) {
                    $chunk = fread($in, 65536);
                    if ($chunk === false) {
                        break;
                    }
                    $written += strlen($chunk);
                    // The real size may differ from the size the zip claims (zip bombs): stop at the limit.
                    if ($written > self::MAX_FILE || $written > $size + 1024) {
                        throw new RuntimeException('A file in the zip is bigger than it claims: ' . self::show($name));
                    }
                    fwrite($out, $chunk);
                }
            } finally {
                fclose($in);
                fclose($out);
            }
        }
    }

    /**
     * Checks one unpacked addon folder.
     *
     * @return array{id: string, name: string, version: string, dir: string}
     */
    private static function check(string $dir): array
    {
        $json = json_decode((string) @file_get_contents($dir . '/addon.json'), true);
        if (! is_array($json)) {
            throw new RuntimeException('addon.json of the package is not valid JSON.');
        }
        $id = (string) ($json['id'] ?? '');
        if (! preg_match('/^[a-z][a-z0-9-]{1,30}$/', $id)) {
            throw new RuntimeException('addon.json has no valid "id".');
        }
        $name = mb_substr(strip_tags((string) ($json['name'] ?? $id)), 0, 60);
        $requires = (string) ($json['requires'] ?? '');
        $theme = NexoraSettings::version();
        if (preg_match('/^\d+\.\d+\.\d+$/', $requires) && $theme !== 'dev' && version_compare($theme, $requires, '<')) {
            throw new RuntimeException("{$name} needs Nexora {$requires} or newer (this panel runs {$theme}). Update the theme first.");
        }
        $seal = Premium::readSeal($id, $json['seal'] ?? null);
        if ($seal === null) {
            throw new RuntimeException("{$name}: this package is not sealed by Pteromarket. Upload the package you received in your Pteromarket ticket.");
        }
        if (! $seal['panel_ok']) {
            throw new RuntimeException("{$name} was made for {$seal['panel']}, not for this panel (" . Premium::host((string) config('app.url')) . '). Ask for a package for this panel in your Pteromarket ticket.');
        }
        if (! $seal['license_ok']) {
            throw new RuntimeException("{$name} belongs to a different Nexora license than the one on this panel.");
        }
        foreach (['backend/routes.php', 'backend/public.php'] as $f) {
            if (is_file($dir . '/' . $f) && ! self::phpLooksOk($dir . '/' . $f)) {
                throw new RuntimeException("{$name}: {$f} is damaged.");
            }
        }

        return ['id' => $id, 'name' => $name, 'version' => mb_substr(preg_replace('/[^0-9a-z.\-]/i', '', (string) ($json['version'] ?? '1.0.0')) ?? '', 0, 20), 'dir' => $dir];
    }

    /** @param array{id: string, name: string, version: string, dir: string} $p */
    private static function place(array $p): array
    {
        $root = Premium::dir();
        if (! is_dir($root) && ! @mkdir($root, 0755, true) && ! is_dir($root)) {
            throw new RuntimeException("The panel cannot create {$root}. Run: mkdir -p {$root} && chown -R www-data:www-data {$root}");
        }
        if (! is_writable($root)) {
            throw new RuntimeException("The panel cannot write to {$root}. Run: chown -R www-data:www-data {$root}");
        }
        $target = $root . '/' . $p['id'];
        $staged = $root . '/.incoming-' . $p['id'] . '-' . Str::lower(Str::random(6));
        self::copyDir($p['dir'], $staged);
        $updated = is_dir($target);
        if ($updated) {
            self::backup($p['id'], $target);
        }
        if (! @rename($staged, $target)) {
            self::remove($staged);
            throw new RuntimeException("{$p['name']} could not be moved into {$target}.");
        }
        Premium::setDisabled($p['id'], false);

        return ['id' => $p['id'], 'name' => $p['name'], 'version' => $p['version'], 'updated' => $updated];
    }

    private static function backup(string $id, string $dir): void
    {
        $backups = storage_path('nexora/premium/backup');
        @mkdir($backups, 0750, true);
        foreach (glob($backups . '/' . $id . '-*') ?: [] as $old) {
            self::remove($old);
        }
        $to = $backups . '/' . $id . '-' . date('Ymd-His');
        if (! @rename($dir, $to)) {
            // another file system: copy, then delete
            self::copyDir($dir, $to);
            self::remove($dir);
        }
        if (is_dir($dir)) {
            throw new RuntimeException('The old version of the addon could not be moved away. Check the folder permissions of ' . Premium::dir() . '.');
        }
    }

    /** Laravel's route cache would hide new addon routes until it is rebuilt. */
    private static function refreshRoutes(): void
    {
        try {
            if (app()->routesAreCached()) {
                Artisan::call('route:clear');
            }
        } catch (Throwable) {
        }
        try {
            if (function_exists('opcache_reset')) {
                @opcache_reset();
            }
        } catch (Throwable) {
        }
    }

    /* ------------------------------------------------------------------ helpers */

    private static function phpLooksOk(string $file): bool
    {
        $code = (string) @file_get_contents($file);

        return str_starts_with(ltrim($code), '<?php');
    }

    private static function copyDir(string $from, string $to): void
    {
        if (! is_dir($to) && ! @mkdir($to, 0755, true) && ! is_dir($to)) {
            throw new RuntimeException("The folder {$to} could not be created.");
        }
        $it = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($from, \FilesystemIterator::SKIP_DOTS), \RecursiveIteratorIterator::SELF_FIRST);
        foreach ($it as $item) {
            $dest = $to . '/' . substr($item->getPathname(), strlen($from) + 1);
            if ($item->isLink()) {
                continue;
            }
            if ($item->isDir()) {
                @mkdir($dest, 0755, true);
            } elseif (! @copy($item->getPathname(), $dest)) {
                throw new RuntimeException('A file of the addon could not be copied.');
            } else {
                @chmod($dest, 0644);
            }
        }
    }

    private static function remove(string $path): void
    {
        if (! file_exists($path) && ! is_link($path)) {
            return;
        }
        if (is_link($path) || is_file($path)) {
            @unlink($path);

            return;
        }
        $it = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($path, \FilesystemIterator::SKIP_DOTS), \RecursiveIteratorIterator::CHILD_FIRST);
        foreach ($it as $item) {
            $item->isDir() && ! $item->isLink() ? @rmdir($item->getPathname()) : @unlink($item->getPathname());
        }
        @rmdir($path);
    }

    private static function show(string $name): string
    {
        return mb_substr(preg_replace('/[^\x20-\x7E]/', '?', $name) ?? '', 0, 120);
    }
}
