<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:bf934871b8
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use RuntimeException;
use Throwable;

/**
 * Server Transfer addon: the SFTP side. Connects to the user's old host (read only: nothing is
 * ever changed or deleted there), lists folders and scans what has to be copied.
 */
final class SftpTransfer
{
    /** phpseclib file types. */
    public const int TYPE_FILE = 1;

    public const int TYPE_DIR = 2;

    public const int TYPE_LINK = 3;

    public static function available(): bool
    {
        return class_exists('\phpseclib3\Net\SFTP');
    }

    /**
     * The address to connect to. The host name is resolved here and the address itself is used for the
     * connection, so it can not change between the check and the connection. Local and private
     * addresses are refused unless the admin allows them (Theme Editor -> Addons -> Server Transfer).
     */
    public static function resolve(string $host, bool $allowPrivate): string
    {
        $host = trim($host, " \t\n\r\0\x0B[]");
        if ($host === '' || strlen($host) > 253) {
            throw new RuntimeException('Enter the host name or IP address of the other hosting.');
        }

        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            $ips = [$host];
        } else {
            if (! preg_match('/^[A-Za-z0-9]([A-Za-z0-9._-]*[A-Za-z0-9])?$/', $host)) {
                throw new RuntimeException('This host name is not valid.');
            }
            $ips = [];
            $v4 = @gethostbynamel($host);
            foreach (is_array($v4) ? $v4 : [] as $ip) {
                $ips[] = $ip;
            }
            $v6 = @dns_get_record($host, DNS_AAAA);
            foreach (is_array($v6) ? $v6 : [] as $record) {
                if (isset($record['ipv6'])) {
                    $ips[] = (string) $record['ipv6'];
                }
            }
        }

        if ($ips === []) {
            throw new RuntimeException('The host name "' . $host . '" could not be found. Check the spelling.');
        }

        if (! $allowPrivate) {
            foreach ($ips as $ip) {
                if (self::isPrivate($ip)) {
                    throw new RuntimeException('This address is on a private or local network and can not be used.');
                }
            }
        }

        // Prefer IPv4: most SFTP servers listen on it.
        foreach ($ips as $ip) {
            if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false) {
                return $ip;
            }
        }

        return $ips[0];
    }

    public static function isPrivate(string $ip): bool
    {
        // IPv4 written inside IPv6 (::ffff:127.0.0.1).
        if (preg_match('/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i', $ip, $m)) {
            $ip = $m[1];
        }
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false) {
            return true;
        }
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false) {
            $long = ip2long($ip);
            // 100.64.0.0/10 (carrier grade NAT) and 0.0.0.0/8 are not covered by the PHP flags on every version.
            if ($long !== false && ($long >> 22 === 0x191 || $long >> 24 === 0)) {
                return true;
            }
        }
        $lower = strtolower($ip);
        if (str_contains($lower, ':') && ($lower === '::1' || $lower === '::' || str_starts_with($lower, 'fe80') || str_starts_with($lower, 'fc') || str_starts_with($lower, 'fd'))) {
            return true;
        }

        return false;
    }

    /**
     * Opens and logs in. $credentials: host, port, username, auth (password|key), password, key, passphrase.
     *
     * @param  array<string, mixed>  $credentials
     * @return \phpseclib3\Net\SFTP
     */
    public static function connect(array $credentials, bool $allowPrivate)
    {
        if (! self::available()) {
            throw new RuntimeException('SFTP support is not installed on this panel yet. Ask the host owner to run: composer require phpseclib/phpseclib:^3.0');
        }

        $ip = self::resolve((string) ($credentials['host'] ?? ''), $allowPrivate);
        $port = (int) ($credentials['port'] ?? 22);
        $user = (string) ($credentials['username'] ?? '');

        try {
            $class = '\phpseclib3\Net\SFTP';
            $sftp = new $class($ip, $port, 15);

            if (($credentials['auth'] ?? 'password') === 'key') {
                $keyText = trim((string) ($credentials['key'] ?? ''));
                if ($keyText === '') {
                    throw new RuntimeException('Paste the private key.');
                }
                $loader = '\phpseclib3\Crypt\PublicKeyLoader';
                $passphrase = (string) ($credentials['passphrase'] ?? '');
                try {
                    $secret = $loader::load($keyText, $passphrase !== '' ? $passphrase : false);
                } catch (Throwable) {
                    throw new RuntimeException('The private key could not be read. Check that it is complete and that the passphrase is right.');
                }
                $ok = $sftp->login($user, $secret);
            } else {
                $ok = $sftp->login($user, (string) ($credentials['password'] ?? ''));
            }
        } catch (RuntimeException $e) {
            throw $e;
        } catch (Throwable $e) {
            throw new RuntimeException('Could not connect to ' . $credentials['host'] . ':' . $port . '. Check the host, the port and that SFTP is enabled there.', 0, $e);
        }

        if (! $ok) {
            throw new RuntimeException('Login failed. Check the username and the password (or key).');
        }
        $sftp->setTimeout(120);

        return $sftp;
    }

    /** SHA256 fingerprint of the server key, shown so the user can recognise their host. */
    public static function fingerprint(mixed $sftp): string
    {
        try {
            $key = (string) $sftp->getServerPublicHostKey();
            $parts = explode(' ', $key);
            $blob = base64_decode($parts[1] ?? '', true);

            return $blob === false ? '' : 'SHA256:' . rtrim(base64_encode(hash('sha256', $blob, true)), '=');
        } catch (Throwable) {
            return '';
        }
    }

    /**
     * One folder of the other host. Sorted folders first.
     *
     * @return array{path: string, entries: list<array{name: string, dir: bool, size: int}>}
     */
    public static function browse(mixed $sftp, string $path): array
    {
        $path = trim($path) === '' ? '.' : trim($path);
        $real = $sftp->realpath($path);
        if ($real === false || $real === '') {
            throw new RuntimeException('The folder "' . $path . '" was not found on the other host.');
        }
        $list = $sftp->rawlist($real);
        if (! is_array($list)) {
            throw new RuntimeException('The folder "' . $real . '" can not be opened on the other host.');
        }

        $entries = [];
        foreach ($list as $name => $attrs) {
            $name = (string) $name;
            if ($name === '.' || $name === '..') {
                continue;
            }
            $type = (int) ($attrs['type'] ?? 0);
            if ($type === self::TYPE_LINK) {
                continue;
            }
            $entries[] = ['name' => $name, 'dir' => $type === self::TYPE_DIR, 'size' => (int) ($attrs['size'] ?? 0)];
        }
        usort($entries, static fn (array $a, array $b): int => [$b['dir'], strtolower($a['name'])] <=> [$a['dir'], strtolower($b['name'])]);

        return ['path' => (string) $real, 'entries' => array_slice($entries, 0, 500)];
    }

    /**
     * Everything below $root: relative paths of the files (with size) and of empty or all folders.
     * Links and special files are skipped and counted.
     *
     * @return array{files: list<array{path: string, size: int}>, dirs: list<string>, bytes: int, skipped: int}
     */
    public static function scan(mixed $sftp, string $root, int $maxFiles, int $maxBytes, ?callable $tick = null): array
    {
        $real = $sftp->realpath($root === '' ? '.' : $root);
        if ($real === false || $real === '') {
            throw new RuntimeException('The folder "' . $root . '" was not found on the other host.');
        }
        $stat = $sftp->stat($real);
        if (is_array($stat) && (int) ($stat['type'] ?? 0) === self::TYPE_FILE) {
            // A single file was chosen.
            return [
                'files' => [['path' => basename($real), 'size' => (int) ($stat['size'] ?? 0)]],
                'dirs' => [],
                'bytes' => (int) ($stat['size'] ?? 0),
                'skipped' => 0,
                'base' => dirname($real),
            ];
        }

        $files = [];
        $dirs = [];
        $bytes = 0;
        $skipped = 0;
        $queue = [['', 0]];

        while ($queue !== []) {
            [$relative, $depth] = array_shift($queue);
            $list = $sftp->rawlist($relative === '' ? $real : $real . '/' . $relative);
            if (! is_array($list)) {
                $skipped++;

                continue;
            }
            foreach ($list as $name => $attrs) {
                $name = (string) $name;
                if ($name === '.' || $name === '..') {
                    continue;
                }
                $type = (int) ($attrs['type'] ?? 0);
                $path = $relative === '' ? $name : $relative . '/' . $name;
                if ($type === self::TYPE_DIR) {
                    if ($depth >= 30) {
                        $skipped++;

                        continue;
                    }
                    $dirs[] = $path;
                    $queue[] = [$path, $depth + 1];
                } elseif ($type === self::TYPE_FILE) {
                    $size = (int) ($attrs['size'] ?? 0);
                    $bytes += $size;
                    $files[] = ['path' => $path, 'size' => $size];
                    if (count($files) > $maxFiles) {
                        throw new RuntimeException('This folder has more than ' . number_format($maxFiles) . ' files. Pick a smaller folder or compress it into one archive first.');
                    }
                    if ($maxBytes > 0 && $bytes > $maxBytes) {
                        throw new RuntimeException('This folder is bigger than the ' . self::gb($maxBytes) . ' allowed for one transfer. Pick a smaller folder.');
                    }
                } else {
                    $skipped++;
                }
            }
            if ($tick !== null) {
                $tick(count($files), $bytes);
            }
        }

        return ['files' => $files, 'dirs' => $dirs, 'bytes' => $bytes, 'skipped' => $skipped, 'base' => $real];
    }

    /** A name that is safe on this server: no folder jumps, no control characters. */
    public static function safeSegment(string $name): string
    {
        $name = preg_replace('/[\x00-\x1F\x7F\\\\]+/u', '_', $name) ?? '';
        $name = trim($name);

        return in_array($name, ['', '.', '..'], true) ? '_' : mb_substr($name, 0, 250);
    }

    /** Joins the destination folder and a relative remote path, segment by segment. */
    public static function localPath(string $dest, string $relative): string
    {
        $parts = [];
        foreach (explode('/', $dest) as $segment) {
            if ($segment !== '' && $segment !== '.' && $segment !== '..') {
                $parts[] = self::safeSegment($segment);
            }
        }
        foreach (explode('/', $relative) as $segment) {
            if ($segment !== '') {
                $parts[] = self::safeSegment($segment);
            }
        }

        return '/' . implode('/', $parts);
    }

    private static function gb(int $bytes): string
    {
        return rtrim(rtrim(number_format($bytes / 1073741824, 1), '0'), '.') . ' GB';
    }
}
