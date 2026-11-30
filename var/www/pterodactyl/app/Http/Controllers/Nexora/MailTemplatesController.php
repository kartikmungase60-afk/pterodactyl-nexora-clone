<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:1b7daaa79e
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\MailTemplates;
use Throwable;

/**
 * Admin -> Mail Templates (/?mails=admin). Administrators only.
 *
 *   GET  /nexora/api/admin/mails                       brand, presets and every template (saved + built-in text)
 *   POST /nexora/api/admin/mails/brand                 look of every e-mail (preset, logo, colours, footer) + on / off
 *   POST /nexora/api/admin/mails/logo                  upload a logo for the e-mails
 *   POST /nexora/api/admin/mails/templates/{key}       save a template
 *   POST /nexora/api/admin/mails/templates/{key}/reset back to the built-in text
 *   POST /nexora/api/admin/mails/preview               the e-mail with unsaved values (sample data)
 *   POST /nexora/api/admin/mails/test                  send that e-mail to an address
 */
class MailTemplatesController extends Controller
{
    private function admin(Request $request): void
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Administrators only.');
    }

    private function fail(string $message, int $status = 422): JsonResponse
    {
        return new JsonResponse(['errors' => [['code' => 'MailTemplateException', 'status' => (string) $status, 'detail' => $message]], 'message' => $message], $status);
    }

    private function key(string $key): string
    {
        abort_unless(isset(MailTemplates::catalog()[$key]), 404, 'Unknown e-mail.');

        return $key;
    }

    public function index(Request $request): JsonResponse
    {
        $this->admin($request);
        $templates = [];
        foreach (MailTemplates::catalog() as $key => $def) {
            $templates[] = [
                'key' => $key,
                'group' => $def['group'],
                'name' => $def['name'],
                'icon' => $def['icon'],
                'description' => $def['description'],
                'required' => ! empty($def['required']),
                'addon' => $def['addon'] ?? null,
                'vars' => array_keys(MailTemplates::sample($key)),
                'defaults' => ['subject' => $def['subject'], 'preheader' => $def['preheader'], 'heading' => $def['heading'], 'body' => $def['body'], 'button' => $def['button']],
                'value' => MailTemplates::template($key),
            ];
        }
        $mail = (string) config('mail.default', '');

        return new JsonResponse([
            'brand' => MailTemplates::brand(),
            'brandName' => MailTemplates::brandName(),
            'presets' => MailTemplates::presets(),
            'templates' => $templates,
            'admin' => (string) $request->user()->email,
            'mailer' => $mail,
            'from' => (string) config('mail.from.address', ''),
        ]);
    }

    public function saveBrand(Request $request): JsonResponse
    {
        $this->admin($request);
        $brand = MailTemplates::cleanBrand((array) $request->input('brand', []));
        MailTemplates::saveBrand($brand);

        return new JsonResponse(['brand' => MailTemplates::brand(), 'brandName' => MailTemplates::brandName()]);
    }

    public function logo(Request $request): JsonResponse
    {
        $this->admin($request);
        $request->validate(['file' => ['required', 'file', 'image', 'mimes:png,jpg,jpeg,webp,gif', 'max:2048', 'dimensions:max_width=2000,max_height=2000']]);
        $file = $request->file('file');
        $ext = strtolower($file->guessExtension() ?: $file->extension());
        if (! in_array($ext, ['png', 'jpg', 'jpeg', 'webp', 'gif'], true)) {
            return $this->fail('Upload a PNG, JPG, WebP or GIF picture.');
        }
        $dir = public_path('nexora/uploads/mail');
        if (! is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        $name = Str::lower(Str::random(24)) . '.' . $ext;
        $file->move($dir, $name);

        return new JsonResponse(['url' => '/nexora/uploads/mail/' . $name]);
    }

    public function save(Request $request, string $key): JsonResponse
    {
        $this->admin($request);
        $key = $this->key($key);
        $template = MailTemplates::cleanTemplate($key, (array) $request->input('template', []));
        MailTemplates::saveTemplate($key, $template);

        return new JsonResponse(['value' => MailTemplates::template($key)]);
    }

    public function reset(Request $request, string $key): JsonResponse
    {
        $this->admin($request);
        $key = $this->key($key);
        MailTemplates::resetTemplate($key);

        return new JsonResponse(['value' => MailTemplates::template($key)]);
    }

    /** @return array{0: string, 1: array<string, string>, 2: array<string, string>} key, template, brand (unsaved values) */
    private function draft(Request $request): array
    {
        $key = $this->key((string) $request->input('key', ''));
        $template = MailTemplates::cleanTemplate($key, (array) $request->input('template', []));
        $brand = MailTemplates::cleanBrand((array) $request->input('brand', []));

        return [$key, $template, $brand];
    }

    public function preview(Request $request): JsonResponse
    {
        $this->admin($request);
        [$key, $template, $brand] = $this->draft($request);
        $template['enabled'] = '1';
        $mail = MailTemplates::render($key, MailTemplates::sample($key), $template, $brand);

        return new JsonResponse(['subject' => $mail['subject'], 'html' => $mail['html'], 'text' => $mail['text']]);
    }

    public function test(Request $request): JsonResponse
    {
        $this->admin($request);
        $to = trim((string) $request->input('to', ''));
        if (! filter_var($to, FILTER_VALIDATE_EMAIL)) {
            return $this->fail('Enter a valid e-mail address.');
        }
        if (! MailTemplates::canTest((int) $request->user()->id)) {
            return $this->fail('Wait a few seconds before sending the next test.', 429);
        }
        [$key, $template, $brand] = $this->draft($request);
        $mail = MailTemplates::render($key, MailTemplates::sample($key), $template, $brand);
        $mail['subject'] = '[Test] ' . $mail['subject'];
        try {
            MailTemplates::send($to, $mail);
        } catch (Throwable $e) {
            $reason = trim((string) preg_replace('/\s+/', ' ', $e->getMessage()));

            return $this->fail('The e-mail could not be sent: ' . mb_substr($reason, 0, 300) . ' Check Admin -> Settings -> Mail (or MAIL_* in .env).', 502);
        }

        return new JsonResponse(['sent' => true, 'message' => 'Test e-mail sent to ' . $to . '.']);
    }
}
