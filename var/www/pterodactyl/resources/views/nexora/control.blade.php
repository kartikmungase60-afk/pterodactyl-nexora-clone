{{--
Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
--}}
{{-- Theme owner control page (/control): code-protected license status and the panel disable switch. --}}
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
    $fmt = function ($iso) {
        if (! $iso) return '—';
        try { return \Carbon\Carbon::parse($iso)->format('d M Y, H:i') . ' UTC'; } catch (\Throwable $e) { return '—'; }
    };
@endphp
<!DOCTYPE html>
<html lang="en" class="{{ $nxMode === 'dark' ? 'dark' : '' }}" data-nx-mode="{{ $nxMode }}">
<head>
    <title>Control · {{ $nxName }}</title>
    @include('nexora._control_head')
</head>
<body>
<div class="wrap">
    <div class="brand"><img src="{{ $nxLogo }}" alt=""><span>{{ $nxName }}</span> <span class="pill y" style="margin-left:4px">CONTROL</span></div>

    @if ($ok ?? '')<div class="flash ok">{{ $ok }}</div>@endif
    @if ($message ?? '')<div class="flash err">{{ $message }}</div>@endif

    @unless ($authed)
        {{-- Login --}}
        <div class="card"><div class="pad">
            <h1>Developer access</h1>
            <p>Enter the control code to continue.</p>
            <form method="post" action="/control" autocomplete="off">
                @csrf
                <input type="hidden" name="action" value="login">
                <div class="field">
                    <label for="code">Access code</label>
                    <input id="code" name="code" type="password" inputmode="numeric" autocomplete="off" autofocus>
                </div>
                <div class="field"><button class="btn p full" type="submit">Continue</button></div>
            </form>
        </div></div>
        <div class="foot">Nexora Theme</div>
    @else
        {{-- License status --}}
        @php $valid = (bool) ($info['valid'] ?? false); $dis = (bool) ($control['disabled'] ?? false); @endphp

        @if ($usesDefaultCode)
            <div class="warn"><i class="fa-solid fa-triangle-exclamation"></i> This panel still uses the default access code. Change it below so only you can open this page.</div>
        @endif

        <div class="card">
            <div class="state {{ $valid ? 'ok' : 'bad' }}">
                <span class="dot"><i class="fa-solid {{ $valid ? 'fa-circle-check' : 'fa-circle-xmark' }}"></i></span>
                <div><b>{{ $valid ? 'License active' : 'License not active' }}</b><small>{{ $info['product'] ?? 'Nexora Theme' }}</small></div>
                <span style="margin-left:auto" class="pill {{ $valid ? 'g' : 'r' }}">{{ $valid ? 'ACTIVE' : 'NOT ACTIVE' }}</span>
            </div>
            <div class="rows">
                <div class="row"><span>Store connection</span><b>
                    @if (($info['connected'] ?? false))
                        <span class="pill g">CONNECTED</span>
                    @elseif (($info['reason'] ?? '') === 'offline')
                        <span class="pill y">OFFLINE</span>
                    @else
                        <span class="pill r">NOT CONNECTED</span>
                    @endif
                </b></div>
                <div class="row"><span>Store</span><b><code>{{ $info['store_host'] ?: '—' }}</code></b></div>
                <div class="row"><span>License key</span><b><code>{{ $info['key'] ?: '—' }}</code></b></div>
                @if (($info['licensed_to'] ?? null))<div class="row"><span>Licensed to</span><b>{{ $info['licensed_to'] }}</b></div>@endif
                <div class="row"><span>Panel address</span><b><code>{{ \Pterodactyl\Nexora\License::host($info['current_panel'] ?? '') ?: '—' }}</code></b></div>
                @if (($info['licensed_panel'] ?? null))<div class="row"><span>Registered for</span><b><code>{{ \Pterodactyl\Nexora\License::host($info['licensed_panel']) }}</code></b></div>@endif
                <div class="row"><span>Last check</span><b>{{ $fmt($info['checked_at'] ?? null) }}</b></div>
                <div class="row"><span>Last verified</span><b>{{ $fmt($info['verified_at'] ?? null) }}</b></div>
                <div class="row"><span>Version</span><b>{{ $info['installed_version'] ?: '—' }}@if (($info['update_available'] ?? false)) <span class="pill y">UPDATE</span>@endif</b></div>
                @unless ($valid)<div class="row"><span>Reason</span><b>{{ $info['message'] ?: $info['reason'] }}</b></div>@endunless
            </div>
        </div>

        {{-- Panel switch --}}
        <div class="card"><div class="pad">
            <h2>Panel status</h2>
            @if ($dis)
                <p>The panel is <b style="color:#f87171">disabled</b> since {{ $fmt($control['disabled_at'] ?? null) }}. Every page shows the notice below.</p>
                @if (($control['reason'] ?? '') !== '')<p class="muted">Reason shown: “{{ $control['reason'] }}”.</p>@endif
                <form method="post" action="/control">
                    @csrf<input type="hidden" name="action" value="enable">
                    <button class="btn p full" type="submit"><i class="fa-solid fa-power-off"></i> Turn the panel back on</button>
                </form>
            @else
                <p>Disabling the panel shows <b>“Panel Has Been Disabled”</b> with your reason on every page. The license pages and this control page stay reachable, so you can turn it back on at any time.</p>
                <form method="post" action="/control" onsubmit="return confirm('Disable the whole panel now?');">
                    @csrf<input type="hidden" name="action" value="disable">
                    <div class="field">
                        <label for="reason">Reason (shown to everyone)</label>
                        <textarea id="reason" name="reason" maxlength="400" placeholder="e.g. This panel is running an unlicensed copy of the Nexora theme. Contact the author to purchase a license."></textarea>
                    </div>
                    <div class="field"><button class="btn d full" type="submit"><i class="fa-solid fa-ban"></i> Disable this panel</button></div>
                </form>
            @endif
        </div></div>

        {{-- 1.8.3: "Get Nexora" pop-up --}}
        @php $pr = $promo ?? \Pterodactyl\Nexora\Control::promo(); @endphp
        <div class="card"><div class="pad">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
                <h2 style="margin:0">Promo pop-up</h2>
                <span style="margin-left:auto" class="pill {{ $pr['enabled'] ? 'g' : 'r' }}">{{ $pr['enabled'] ? 'ON' : 'OFF' }}</span>
            </div>
            <p>A “Get Nexora” pop-up with a picture of the panel and a <b>Buy now</b> button. By default only the demo account sees it, once after every sign in. Off by default.</p>
            <form method="post" action="/control" enctype="multipart/form-data" autocomplete="off">
                @csrf<input type="hidden" name="action" value="promo">
                <div class="field">
                    <label for="pr-enabled">Pop-up</label>
                    <select id="pr-enabled" name="enabled">
                        <option value="0" @selected(! $pr['enabled'])>Off</option>
                        <option value="1" @selected($pr['enabled'])>On</option>
                    </select>
                </div>
                <div class="field">
                    <label for="pr-audience">Shown to</label>
                    <select id="pr-audience" name="audience">
                        <option value="demo" @selected($pr['audience'] === 'demo')>Only the demo account (after it signs in)</option>
                        <option value="everyone" @selected($pr['audience'] === 'everyone')>Everyone who signs in</option>
                    </select>
                </div>
                <div class="field"><label for="pr-badge">Badge</label><input id="pr-badge" name="badge" maxlength="40" value="{{ $pr['badge'] }}"></div>
                <div class="field"><label for="pr-title">Title</label><input id="pr-title" name="title" maxlength="80" value="{{ $pr['title'] }}"></div>
                <div class="field"><label for="pr-text">Text</label><textarea id="pr-text" name="text" maxlength="400">{{ $pr['text'] }}</textarea></div>
                <div class="field"><label for="pr-button">Button text</label><input id="pr-button" name="button" maxlength="30" value="{{ $pr['button'] }}"></div>
                <div class="field"><label for="pr-url">Button link</label><input id="pr-url" name="url" type="url" maxlength="490" value="{{ $pr['url'] }}" placeholder="{{ \Pterodactyl\Nexora\Control::PROMO_URL }}"></div>
                <hr>
                <div style="display:flex;align-items:center;gap:10px;margin-bottom:4px">
                    <h2 style="margin:0">Discount coupon</h2>
                    <span style="margin-left:auto" class="pill {{ $pr['coupon_enabled'] ? 'g' : 'r' }}">{{ $pr['coupon_enabled'] ? $pr['coupon_percent'] . '% OFF' : 'OFF' }}</span>
                </div>
                <p>Shown in the pop-up. The code stays hidden until a visitor clicks <b>Claim</b>; each visitor counts once, and when the limit is reached the pop-up says the coupons are gone. Create the same code with the same discount on BuiltByBit.</p>
                <div class="field">
                    <label for="pr-cpn">Coupon</label>
                    <select id="pr-cpn" name="coupon_enabled">
                        <option value="0" @selected(! $pr['coupon_enabled'])>Off</option>
                        <option value="1" @selected($pr['coupon_enabled'])>On</option>
                    </select>
                </div>
                <div class="field"><label for="pr-code">Coupon code</label><input id="pr-code" name="coupon_code" maxlength="40" value="{{ $pr['coupon_code'] }}" placeholder="e.g. NEXORA20" style="text-transform:uppercase;font-family:ui-monospace,Menlo,Consolas,monospace"></div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px">
                    <div><label for="pr-pct">Discount (%)</label><input id="pr-pct" name="coupon_percent" type="number" min="1" max="100" value="{{ $pr['coupon_percent'] }}"></div>
                    <div><label for="pr-lim">How many people (0 = no limit)</label><input id="pr-lim" name="coupon_limit" type="number" min="0" max="100000" value="{{ $pr['coupon_limit'] }}"></div>
                </div>
                <div class="field" style="margin-top:14px"><label for="pr-note">Small text under the code</label><input id="pr-note" name="coupon_note" maxlength="120" value="{{ $pr['coupon_note'] }}"></div>
                <p class="note" style="margin-top:8px">Claimed: <b>{{ $promoClaims ?? 0 }}</b>{{ $pr['coupon_limit'] > 0 ? ' of ' . $pr['coupon_limit'] : '' }}. A new code starts the counter from zero.</p>
                <hr>
                <div class="field">
                    <label for="pr-image">Panel picture (PNG, JPG or WebP, best 1600 × 1000)</label>
                    @if ($pr['image'] !== '')
                        <img src="{{ $pr['image'] }}" alt="" style="display:block;width:100%;border-radius:10px;border:1px solid var(--nx-line,var(--border));margin-bottom:8px">
                        <label style="display:flex;align-items:center;gap:8px;font-weight:600;margin-bottom:8px"><input type="checkbox" name="remove_image" value="1" style="width:auto"> Remove this picture</label>
                    @endif
                    <input id="pr-image" name="image" type="file" accept="image/png,image/jpeg,image/webp">
                    <p class="note" style="margin-top:6px">Empty: a drawn preview of the panel in the theme colours is shown.</p>
                </div>
                <div class="field"><button class="btn p full" type="submit"><i class="fa-solid fa-floppy-disk"></i> Save pop-up</button></div>
            </form>
            @if ($pr['coupon_enabled'] && ($promoClaims ?? 0) > 0)
                <form method="post" action="/control" style="margin-top:10px" onsubmit="return confirm('Start the coupon counter from zero?');">
                    @csrf<input type="hidden" name="action" value="promo_reset">
                    <button class="btn ghost full" type="submit"><i class="fa-solid fa-rotate-left"></i> Reset the coupon counter</button>
                </form>
            @endif
        </div></div>

        {{-- Access code --}}
        <div class="card"><div class="pad">
            <h2>Access code</h2>
            <form method="post" action="/control" autocomplete="off">
                @csrf<input type="hidden" name="action" value="code">
                <div class="field"><label for="current">Current code</label><input id="current" name="current" type="password" autocomplete="off"></div>
                <div class="field"><label for="new">New code</label><input id="new" name="new" type="password" autocomplete="off" placeholder="4–100 characters"></div>
                <div class="field"><button class="btn ghost full" type="submit">Change code</button></div>
            </form>
            <p class="note" style="margin-top:12px">The code is stored only as a bcrypt hash, never in plain text.</p>
        </div></div>

        <form method="post" action="/control" style="text-align:center">
            @csrf<input type="hidden" name="action" value="logout">
            <button class="btn ghost" type="submit">Log out</button>
        </form>
        <div class="foot">Nexora Theme &middot; developer control &middot; <a href="/dmca" style="color:inherit">Copyright &amp; DMCA</a></div>
    @endunless
</div>
</body>
</html>
