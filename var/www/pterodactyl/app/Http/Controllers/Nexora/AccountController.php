<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:082ce5c2ca
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\User;
use Throwable;

/**
 * Nexora account page: profile picture and first / last name.
 */
class AccountController extends Controller
{
    private const string DIR = 'nexora/avatars';

    private const string BANNER_DIR = 'nexora/banners';

    /** Avatar URL of a user ('' when none). */
    public static function avatarFor(?int $userId): string
    {
        if (! $userId) {
            return '';
        }
        try {
            $path = (string) DB::table('nexora_user_avatars')->where('user_id', $userId)->value('path');
        } catch (Throwable) {
            return '';
        }

        return $path !== '' && is_file(public_path(ltrim($path, '/'))) ? $path : '';
    }

    public function profile(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return new JsonResponse($this->payload($user));
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name_first' => ['required', 'string', 'min:1', 'max:191'],
            'name_last' => ['nullable', 'string', 'max:191'],
        ]);

        /** @var User $user */
        $user = $request->user();
        $user->forceFill([
            'name_first' => trim($data['name_first']),
            'name_last' => trim((string) ($data['name_last'] ?? '')),
        ])->save();

        return new JsonResponse($this->payload($user->refresh()));
    }

    public function uploadAvatar(Request $request): JsonResponse
    {
        $request->validate([
            'avatar' => ['required', 'file', 'image', 'mimes:png,jpg,jpeg,webp,gif', 'max:2048', 'dimensions:max_width=4096,max_height=4096'],
        ]);

        /** @var User $user */
        $user = $request->user();
        $file = $request->file('avatar');
        $ext = strtolower((string) $file->guessExtension()); // 1.8.14: from the content only, never the name the browser sent
        abort_unless(in_array($ext, ['png', 'jpg', 'jpeg', 'webp', 'gif'], true), 422, 'Unsupported image type.');

        $dir = public_path(self::DIR);
        if (! is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        $name = $user->id . '-' . Str::random(16) . '.' . $ext;
        $file->move($dir, $name);

        $this->deleteFile($user->id);
        DB::table('nexora_user_avatars')->updateOrInsert(
            ['user_id' => $user->id],
            ['path' => '/' . self::DIR . '/' . $name, 'updated_at' => now(), 'created_at' => now()]
        );

        return new JsonResponse($this->payload($user));
    }

    /** The cover image on Account → Overview. @return array{url: string, position: int} */
    public static function bannerFor(?int $userId): array
    {
        if (! $userId) {
            return ['url' => '', 'position' => 50];
        }
        try {
            $row = DB::table('nexora_user_banners')->where('user_id', $userId)->first(['path', 'position']);
        } catch (Throwable) {
            return ['url' => '', 'position' => 50];
        }
        $path = (string) ($row->path ?? '');

        return [
            'url' => $path !== '' && is_file(public_path(ltrim($path, '/'))) ? $path : '',
            'position' => (int) ($row->position ?? 50),
        ];
    }

    public function uploadBanner(Request $request): JsonResponse
    {
        $request->validate([
            'banner' => ['required', 'file', 'image', 'mimes:png,jpg,jpeg,webp,gif', 'max:5120', 'dimensions:max_width=6000,max_height=4000'],
        ]);

        /** @var User $user */
        $user = $request->user();
        $file = $request->file('banner');
        $ext = strtolower((string) $file->guessExtension()); // 1.8.14: from the content only, never the name the browser sent
        abort_unless(in_array($ext, ['png', 'jpg', 'jpeg', 'webp', 'gif'], true), 422, 'Unsupported image type.');

        $dir = public_path(self::BANNER_DIR);
        if (! is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        $name = $user->id . '-' . Str::random(16) . '.' . $ext;
        $file->move($dir, $name);

        $this->deleteBannerFile((int) $user->id);
        DB::table('nexora_user_banners')->updateOrInsert(
            ['user_id' => $user->id],
            ['path' => '/' . self::BANNER_DIR . '/' . $name, 'position' => 50, 'updated_at' => now(), 'created_at' => now()]
        );

        return new JsonResponse($this->payload($user));
    }

    /** Moves the visible part of the cover image up or down. */
    public function bannerPosition(Request $request): JsonResponse
    {
        $data = $request->validate(['position' => ['required', 'integer', 'min:0', 'max:100']]);
        /** @var User $user */
        $user = $request->user();
        DB::table('nexora_user_banners')->where('user_id', $user->id)->update(['position' => (int) $data['position'], 'updated_at' => now()]);

        return new JsonResponse($this->payload($user));
    }

    public function deleteBanner(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $this->deleteBannerFile((int) $user->id);
        DB::table('nexora_user_banners')->where('user_id', $user->id)->delete();

        return new JsonResponse($this->payload($user));
    }

    private function deleteBannerFile(int $userId): void
    {
        try {
            $old = (string) DB::table('nexora_user_banners')->where('user_id', $userId)->value('path');
        } catch (Throwable) {
            return;
        }
        if ($old !== '' && str_starts_with($old, '/' . self::BANNER_DIR . '/') && ! str_contains($old, '..')) {
            @unlink(public_path(ltrim($old, '/')));
        }
    }

    public function deleteAvatar(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $this->deleteFile($user->id);
        DB::table('nexora_user_avatars')->where('user_id', $user->id)->delete();

        return new JsonResponse($this->payload($user));
    }

    /** Google / Discord accounts: which can be connected and which are. */
    public function social(Request $request, NexoraSettings $settings): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $rows = collect();
        try {
            $rows = DB::table('nexora_social_accounts')->where('user_id', $user->id)->get();
        } catch (Throwable) {
            $rows = collect();
        }

        $out = [];
        foreach (\Pterodactyl\Nexora\SocialProviders::ALL as $provider) {
            $ready = \Pterodactyl\Nexora\SocialProviders::ready($provider, $settings);
            $row = $rows->firstWhere('provider', $provider);
            if (! $ready && $row === null) {
                continue;
            }
            $out[] = [
                'provider' => $provider,
                'label' => \Pterodactyl\Nexora\SocialProviders::label($provider, $settings),
                'enabled' => $ready,
                'linked' => $row !== null,
                'email' => (string) ($row->email ?? ''),
                'name' => (string) ($row->name ?? ''),
                'avatar' => (string) ($row->avatar ?? ''),
                'via' => (string) ($row->via ?? ''),
                'linked_at' => isset($row->created_at) ? (string) $row->created_at : '',
                'last_used' => isset($row->updated_at) ? (string) $row->updated_at : '',
            ];
        }

        return new JsonResponse(['accounts' => $out, 'email' => (string) $user->email]);
    }

    public function unlinkSocial(Request $request, string $provider): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless(in_array($provider, \Pterodactyl\Nexora\SocialProviders::ALL, true), 404);
        DB::table('nexora_social_accounts')->where('user_id', $user->id)->where('provider', $provider)->delete();

        return new JsonResponse(['unlinked' => true]);
    }

    private function deleteFile(int $userId): void
    {
        $old = (string) DB::table('nexora_user_avatars')->where('user_id', $userId)->value('path');
        if ($old !== '' && str_starts_with($old, '/' . self::DIR . '/') && ! str_contains($old, '..')) {
            @unlink(public_path(ltrim($old, '/')));
        }
    }

    /** @return array<string, mixed> */
    private function payload(User $user): array
    {
        return [
            'avatar' => self::avatarFor((int) $user->id),
            'banner' => self::bannerFor((int) $user->id),
            'name_first' => (string) ($user->name_first ?? ''),
            'name_last' => (string) ($user->name_last ?? ''),
            'username' => (string) $user->username,
            'email' => (string) $user->email,
            'admin' => (bool) $user->root_admin,
            'two_factor' => (bool) ($user->use_totp ?? false),
            'created_at' => optional($user->created_at)->toIso8601String(),
        ];
    }
}
