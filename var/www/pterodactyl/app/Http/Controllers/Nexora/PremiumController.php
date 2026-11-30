<?php
/* nxw:NXW-DF8D8908298B */

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Contracts\View\View;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\NexoraCss;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\Notifications;
use Pterodactyl\Nexora\License;
use Pterodactyl\Nexora\Premium;
use Pterodactyl\Nexora\PremiumInstaller;
use RuntimeException;
use Throwable;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * 1.8.41 Theme Editor → Premium: the premium addon catalog, checkout and orders. 1.8.43: Upload Addon (zip install),
 * uninstall, and the state of every installed addon (sealed for this panel + the panel's Nexora license).
 */
class PremiumController extends Controller
{
    private function admin(Request $request): void
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Only administrators can manage premium addons.');
    }

    public function index(Request $request): JsonResponse
    {
        $this->admin($request);

        return response()->json($this->payload());
    }

    public function checkout(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate(['item' => ['required', 'string', 'in:bundle,' . implode(',', array_keys(Premium::catalog()))]]);

        return response()->json(Premium::checkout($data['item'], (int) $request->user()->id));
    }

    /**
     * 1.8.43 "Upload Addon": installs the zip the buyer got in their Pteromarket ticket. No license key: the package is
     * sealed for this panel and runs while the panel's Nexora license is active.
     */
    public function upload(Request $request): JsonResponse
    {
        $this->admin($request);
        $request->validate(['file' => ['required', 'file', 'max:' . (int) (PremiumInstaller::MAX_UPLOAD / 1024)]]);
        $file = $request->file('file');
        abort_unless(strtolower((string) $file->getClientOriginalExtension()) === 'zip', 422, 'Upload the addon package as a .zip file.');
        try {
            $done = PremiumInstaller::install((string) $file->getRealPath());
        } catch (RuntimeException $e) {
            return response()->json(['errors' => [['code' => 'AddonInstallFailed', 'status' => '422', 'detail' => $e->getMessage()]]], 422);
        } catch (Throwable $e) {
            report($e);

            return response()->json(['errors' => [['code' => 'AddonInstallFailed', 'status' => '500', 'detail' => 'The addon could not be installed. The panel log has the details.']]], 500);
        } finally {
            @unlink((string) $file->getRealPath());
        }

        return response()->json(['installed_now' => $done] + $this->payload());
    }

    public function uninstall(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate(['id' => ['required', 'string', 'regex:/^[a-z][a-z0-9-]{1,30}$/']]);
        try {
            PremiumInstaller::uninstall($data['id']);
        } catch (RuntimeException $e) {
            return response()->json(['errors' => [['code' => 'AddonUninstallFailed', 'status' => '422', 'detail' => $e->getMessage()]]], 422);
        }

        return response()->json($this->payload());
    }

    /** Asks Pteromarket about the theme license again (the addons follow it). */
    public function recheck(Request $request): JsonResponse
    {
        $this->admin($request);
        try {
            License::status(true);
        } catch (Throwable) {
        }
        Premium::forget();

        return response()->json($this->payload());
    }

    public function toggle(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate(['id' => ['required', 'string', 'regex:/^[a-z][a-z0-9-]{1,30}$/'], 'enabled' => ['required', 'boolean']]);
        abort_unless(isset(Premium::installed()[$data['id']]), 404, 'This addon is not installed.');
        Premium::setDisabled($data['id'], ! $data['enabled']);

        return response()->json($this->payload());
    }

    /** PayPal sends the buyer back here after paying. */
    public function thanks(Request $request): View
    {
        $this->admin($request);
        $ref = (string) $request->query('ref', '');
        $order = preg_match('/^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/', $ref) ? Premium::returned($ref, $request->query()) : null;
        if ($order !== null && ($order['first_return'] ?? false)) {
            Notifications::push(
                (int) $request->user()->id, 'premium_paid', 'Payment successful: ' . $order['name'],
                'Open a ticket on pteromarket.com with order ' . $order['ref'] . ' to get your addon package, then upload it in Admin → Extensions → Nexora Premium Addons.',
                '/panel/extensions?nexora=premium', 'circle-check', 'success'
            );
        }
        $settings = app(NexoraSettings::class)->all();

        return view('nexora.premium-thanks', [
            'order' => $order,
            'ref' => $ref,
            'ticket' => Premium::TICKET_URL,
            'store' => Premium::STORE_URL,
            'panel' => rtrim((string) config('app.url'), '/'),
            'css' => NexoraCss::build($settings),
            'name' => (string) ($settings['site_name'] ?? '') ?: (string) config('app.name', 'Pterodactyl'),
        ]);
    }

    /** dist/ files of an active addon (addon.js, addon.css, pictures). */
    public function asset(string $id, string $file): BinaryFileResponse
    {
        $path = Premium::asset($id, $file);
        abort_if($path === null, 404);
        $type = match (pathinfo($path, PATHINFO_EXTENSION)) {
            'js' => 'application/javascript; charset=utf-8',
            'css' => 'text/css; charset=utf-8',
            'svg' => 'image/svg+xml',
            'png' => 'image/png',
            'webp' => 'image/webp',
            'jpg' => 'image/jpeg',
            default => 'font/woff2',
        };

        return response()->file($path, [
            'Content-Type' => $type,
            'Cache-Control' => 'private, max-age=604800',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function payload(): array
    {
        $installed = [];
        foreach (Premium::installed() as $id => $a) {
            $state = Premium::state($id);
            $seal = $state['seal'];
            $installed[] = [
                'id' => $id, 'name' => $a['name'], 'version' => $a['version'], 'requires' => $a['requires'], 'theme_ok' => $a['theme_ok'],
                'enabled' => ! Premium::disabled($id), 'active' => $state['code'] === 'active',
                'state' => $state['code'], 'message' => $state['message'],
                'seal' => $seal === null ? null : [
                    'panel' => $seal['panel'], 'licensee' => $seal['licensee'], 'order' => $seal['order'], 'issued' => $seal['issued'], 'bound' => $seal['bound'],
                ],
                'pages' => $this->pagesOf($a),
            ];
        }
        $orders = array_values(array_map(static fn (array $o): array => [
            'ref' => $o['ref'], 'item' => $o['item'], 'name' => $o['name'], 'price' => $o['price'], 'currency' => $o['currency'] ?? 'USD',
            'status' => $o['status'], 'created' => $o['created'], 'paid' => $o['paid'],
        ], array_filter(Premium::orders(), static fn (array $o): bool => $o['status'] !== 'started' || ($o['created'] ?? 0) > time() - 86400)));

        return [
            'catalog' => Premium::catalog(),
            'bundle' => Premium::bundle(),
            'currency' => Premium::CURRENCY,
            'installed' => $installed,
            'orders' => $orders,
            'ticket' => Premium::TICKET_URL,
            'store' => Premium::STORE_URL,
            'folder' => Premium::dir(),
            'panel' => Premium::host((string) config('app.url')),
            'theme_license' => Premium::themeLicensed(),
            'zip' => class_exists(\ZipArchive::class),
            'max_upload' => PremiumInstaller::MAX_UPLOAD,
        ];
    }

    /** Admin pages an addon declares in addon.json ("admin_pages": [{"id", "label", "icon"}]), for the Open buttons. */
    private function pagesOf(array $a): array
    {
        $out = [];
        foreach ((array) ($a['admin_pages'] ?? []) as $p) {
            if (is_array($p) && preg_match('/^[a-z][a-z0-9-]{1,40}$/', (string) ($p['id'] ?? ''))) {
                $out[] = ['id' => $p['id'], 'label' => mb_substr(strip_tags((string) ($p['label'] ?? $p['id'])), 0, 40), 'icon' => preg_replace('/[^a-z0-9-]/', '', (string) ($p['icon'] ?? 'arrow-right')) ?: 'arrow-right'];
            }
        }

        return $out;
    }
}
