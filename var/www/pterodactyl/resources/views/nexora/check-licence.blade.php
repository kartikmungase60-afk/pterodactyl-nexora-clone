{{--
Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
--}}
{{-- Public license status page (/check-licence): anyone can see whether this panel's Nexora license is active. --}}
@php
    $nxCss = '';
    $nxName = config('app.name', 'Pterodactyl');
    $nxMode = 'dark';
    $nxLogo = '/nexora/logo.png';
    try {
        $all = app(\Pterodactyl\Nexora\NexoraSettings::class)->all();
        $nxCss = \Pterodactyl\Nexora\NexoraCss::build($all);
        $nxName = ($all['site_name'] ?? '') !== '' ? $all['site_name'] : $nxName;
        $nxMode = ($all['default_mode'] ?? 'dark') === 'light' ? 'light' : 'dark';
        $nxLogoDark = ($all['logo_dark'] ?? '') !== '' ? $all['logo_dark'] : '/nexora/logo.png';
        $nxLogoLight = ($all['logo_light'] ?? '') !== '' ? $all['logo_light'] : $nxLogoDark;
        $nxLogo = $nxMode === 'light' ? $nxLogoLight : $nxLogoDark;
    } catch (\Throwable $e) {
        $nxCss = '';
    }
@endphp
@php
    $valid = (bool) ($info['valid'] ?? false);
    $fmt = function ($iso) {
        if (! $iso) return '—';
        try { return \Carbon\Carbon::parse($iso)->format('d M Y, H:i') . ' UTC'; } catch (\Throwable $e) { return '—'; }
    };
@endphp
<!DOCTYPE html>
<html lang="en" class="{{ $nxMode === 'dark' ? 'dark' : '' }}" data-nx-mode="{{ $nxMode }}">
<head>
    <title>License status · {{ $nxName }}</title>
    @include('nexora._control_head')
</head>
<body>
<div class="wrap">
    <div class="brand"><img src="{{ $nxLogo }}" alt=""><span>{{ $nxName }}</span></div>

    <div class="card {{ $valid ? 'ok' : 'bad' }}">
        <div class="state">
            <span class="dot"><i class="fa-solid {{ $valid ? 'fa-circle-check' : 'fa-circle-xmark' }}"></i></span>
            <div>
                <b>{{ $valid ? 'License active' : 'License not active' }}</b>
                <small>{{ $info['product'] ?? 'Nexora Theme' }}</small>
            </div>
            <span style="margin-left:auto" class="pill {{ $valid ? 'g' : 'r' }}">{{ $valid ? 'ACTIVE' : 'NOT ACTIVE' }}</span>
        </div>
        <div class="rows">
            <div class="row"><span>Panel</span><b><code>{{ \Pterodactyl\Nexora\License::host($info['current_panel'] ?? '') ?: '—' }}</code></b></div>
            {{-- This page is public, so it never shows the licensee (name / e-mail) or the key: those are only on /control. --}}
            <div class="row"><span>Last checked</span><b>{{ $fmt($info['checked_at'] ?? null) }}</b></div>
            @if (! $valid && ($info['message'] ?? '') !== '')
                <div class="row"><span>Status</span><b>{{ $info['message'] }}</b></div>
            @endif
        </div>
    </div>

    @unless ($valid)
        <div class="card"><div class="pad">
            <p style="margin:0">This panel is running the Nexora theme without an active license. If this is your panel, open your account on the store and activate or reinstall the theme. If you believe someone is using the files without a licence, you can report it to the theme author.</p>
        </div></div>
    @endunless

    <div class="foot">Nexora Theme &middot; license status &middot; <a href="/dmca" style="color:inherit">Copyright &amp; report a leak</a></div>
</div>
</body>
</html>
