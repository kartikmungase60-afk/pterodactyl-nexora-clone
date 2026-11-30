{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:eb489fbd7e --}}
{{--
    Nexora /home: Plans section, layout "Pricing" (1.8.47). nx-wm: nexora/home-pricing
    Category tabs on top, one row of plan cards per category, the period switch shows the monthly price of every period
    and what it saves against paying monthly. Uses the same data-plans script as the Store layout.
--}}
@php
    $monthsOf = ['weekly' => 7 / 30, 'monthly' => 1, 'quarterly' => 3, 'semiannually' => 6, 'annually' => 12, 'onetime' => 0];
@endphp
<div class="eh-pricing" data-plans>
    @if (count($catalog) > 1)
        <div class="eh-pricing-tabs eh-scroller" role="tablist" aria-label="Games">
            @foreach ($catalog as $i => $cat)
                @php $catImg = $cat['image'] ?: (($cat['items'][0]['image'] ?? '') ?: ($cat['items'][0]['egg']['image'] ?? '')); @endphp
                <button type="button" role="tab" class="eh-ptab {{ $i === 0 ? 'is-on' : '' }}" data-cat="{{ $cat['id'] }}" aria-selected="{{ $i === 0 ? 'true' : 'false' }}">
                    <span class="eh-ptab-img" @if ($catImg) style="background-image:url('{{ $catImg }}')" @endif>@if (! $catImg)<i class="fa-solid fa-{{ $cat['icon'] ?: 'gamepad' }}"></i>@endif</span>
                    <span data-tx>{{ $cat['name'] }}</span>
                </button>
            @endforeach
        </div>
    @endif

    @foreach ($catalog as $i => $cat)
        @php
            $cycles = [];
            foreach ($cat['items'] as $p) { foreach (array_keys($p['prices']) as $cy) { $cycles[$cy] = true; } }
            $cycles = array_values(array_filter(array_keys($cycleNames), fn ($cy) => isset($cycles[$cy])));
            $default = in_array('monthly', $cycles, true) ? 'monthly' : ($cycles[0] ?? 'monthly');
        @endphp
        <div class="eh-pricing-panel" data-panel="{{ $cat['id'] }}" data-cycle="{{ $default }}" @if ($i !== 0) hidden @endif>
            <div class="eh-pricing-bar">
                <div class="eh-pricing-cat">
                    <h3 data-tx>{{ $cat['name'] }}</h3>
                    @if ($cat['description'] !== '')<p data-tx>{{ $cat['description'] }}</p>@endif
                </div>
                @if (count($cycles) > 1)
                    <div class="eh-cycles eh-scroller" role="radiogroup" aria-label="Billing period">
                        @foreach ($cycles as $cy)
                            <button type="button" data-set-cycle="{{ $cy }}" class="{{ $cy === $default ? 'is-on' : '' }}" data-tx>{{ $cycleNames[$cy] }}</button>
                        @endforeach
                    </div>
                @endif
            </div>
            <div class="eh-pricing-grid" style="--n:{{ min(4, max(1, count($cat['items']))) }}">
                @foreach ($cat['items'] as $j => $p)
                    @php
                        $monthly = $p['prices']['monthly'] ?? null;
                        $featured = $p['badge'] !== '';
                    @endphp
                    <article class="eh-pc {{ $featured ? 'is-featured' : '' }}" data-reveal style="--d:{{ $j % 4 }}">
                        @if ($featured)<span class="eh-pc-badge" data-tx>{{ $p['badge'] }}</span>@endif
                        <header>
                            <h4 data-tx>{{ $p['name'] }}</h4>
                            @if ($p['description'] !== '')<p data-tx>{{ $p['description'] }}</p>@endif
                        </header>
                        <div class="eh-price eh-pc-price">
                            @foreach ($p['prices'] as $cy => $cents)
                                @php
                                    $m = $monthsOf[$cy] ?? 1;
                                    $perMonth = $m >= 1 ? (int) round($cents / $m) : (int) $cents;
                                    $save = ($monthly && $m > 1) ? (int) round((1 - ($perMonth / $monthly)) * 100) : 0;
                                @endphp
                                <span class="eh-price-v" data-for="{{ $cy }}">
                                    <b>{{ \Pterodactyl\Nexora\Website::price($perMonth, $currency) }}</b>
                                    <small data-tx>{{ $cy === 'onetime' ? 'once' : ($cy === 'weekly' ? '/wk' : '/mo') }}</small>
                                    @if ($m > 1)
                                        <em class="eh-pc-bill" data-tx="Billed {price} every {n} months" data-tx-vars="{{ json_encode(['price' => \Pterodactyl\Nexora\Website::price((int) $cents, $currency), 'n' => (string) $m]) }}">Billed {{ \Pterodactyl\Nexora\Website::price((int) $cents, $currency) }} every {{ $m }} months</em>
                                    @endif
                                    @if ($save > 0)<em class="eh-pc-save" data-tx="Save {n}%" data-tx-vars="{{ json_encode(['n' => (string) $save]) }}">Save {{ $save }}%</em>@endif
                                </span>
                            @endforeach
                        </div>
                        @if ($p['sold_out'])
                            <span class="eh-btn eh-btn-block is-disabled"><i class="fa-solid fa-ban"></i> <span data-tx>Sold out</span></span>
                        @else
                            <a class="eh-btn eh-btn-block {{ $featured ? 'eh-btn-primary' : 'eh-btn-soft' }}" href="{{ \Pterodactyl\Nexora\Website::orderUrl((int) $cat['id'], (int) $p['id'], $signedIn) }}">
                                <span data-tx>Deploy now</span> <i class="fa-solid fa-arrow-right"></i>
                            </a>
                        @endif
                        <ul class="eh-pc-specs">
                            <li><i class="fa-solid fa-memory"></i><span data-tx>Memory</span><b @if ((int) $p['memory'] <= 0) data-tx @endif>{{ $mem((int) $p['memory']) }}</b></li>
                            <li><i class="fa-solid fa-microchip"></i><span data-tx>CPU</span><b @if ((int) $p['cpu'] <= 0) data-tx @endif>{{ $cpu((int) $p['cpu']) }}</b></li>
                            <li><i class="fa-solid fa-hard-drive"></i><span data-tx>NVMe storage</span><b @if ((int) $p['disk'] <= 0) data-tx @endif>{{ $mem((int) $p['disk']) }}</b></li>
                            @if ($p['databases'] > 0)<li><i class="fa-solid fa-database"></i><span data-tx>Databases</span><b>{{ $p['databases'] }}</b></li>@endif
                            @if ($p['backups'] > 0)<li><i class="fa-solid fa-cloud-arrow-up"></i><span data-tx>Backups</span><b>{{ $p['backups'] }}</b></li>@endif
                            @if ($p['allocations'] > 0)<li><i class="fa-solid fa-network-wired"></i><span data-tx>Extra ports</span><b>+{{ $p['allocations'] }}</b></li>@endif
                        </ul>
                        @if (count($p['features']))
                            <ul class="eh-pc-feats">
                                @foreach (array_slice($p['features'], 0, 6) as $feat)<li><i class="fa-solid fa-check"></i> <span data-tx>{{ $feat }}</span></li>@endforeach
                            </ul>
                        @endif
                        @if ($p['setup_fee'] > 0)<small class="eh-pc-setup" data-tx="+ {price} one-time setup fee" data-tx-vars="{{ json_encode(['price' => \Pterodactyl\Nexora\Website::price((int) $p['setup_fee'], $currency)]) }}">+ {{ \Pterodactyl\Nexora\Website::price((int) $p['setup_fee'], $currency) }} one-time setup fee</small>@endif
                    </article>
                @endforeach
            </div>
        </div>
    @endforeach
    <p class="eh-pricing-note"><i class="fa-solid fa-shield-halved"></i> <span data-tx>No contract. Your server is set up right after payment, and you cancel any time from your client area.</span></p>
</div>
