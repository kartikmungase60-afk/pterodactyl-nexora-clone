{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:81deebe7d7 --}}
{{--
    Nexora /home: hero layout "Deploy" (1.8.47). nx-wm: nexora/home-hero-deploy
    Text on the left, a server configurator on the right that reads the Billing Module: pick a game, pick a plan, see
    the price, "Deploy now" opens the checkout for exactly that plan. Without plans the card says why.
--}}
@php
    $deployCats = array_slice($catalog, 0, 6);
    $perMonthOf = function (array $p): ?int {
        if (isset($p['prices']['monthly'])) { return (int) $p['prices']['monthly']; }
        foreach (['quarterly' => 3, 'semiannually' => 6, 'annually' => 12] as $cy => $m) {
            if (isset($p['prices'][$cy])) { return (int) round($p['prices'][$cy] / $m); }
        }

        return null;
    };
    $trust = count($h['stats']) ? array_slice($h['stats'], 0, 3) : [
        ['value' => number_format($planCount), 'label' => 'Plans'],
        ['value' => number_format((int) $totals['servers']), 'label' => 'Servers running'],
        ['value' => count($locations ?? []) ?: '24/7', 'label' => count($locations ?? []) ? 'Locations' : 'Support'],
    ];
@endphp
<section class="eh-dh" data-hero-bg="{{ $heroBg }}" style="--eh-hero-img:url('{{ $heroImage }}');--eh-hero-dim:{{ $h['overlay'] / 100 }}">
    <div class="eh-dh-bg" aria-hidden="true">
        @if ($heroBg === 'image')<div class="eh-dh-img"></div>@endif
        <div class="eh-dh-lines"></div>
    </div>
    <div class="eh-wrap eh-dh-in">
        <div class="eh-dh-text">
            @if ($h['badge'] !== '')
                <span class="eh-dh-badge"><i class="fa-solid fa-circle"></i><span data-tx>{{ $h['badge'] }}</span></span>
            @endif
            <h1 data-tx="{{ $h['title'] }}" data-tx-hl="{{ $h['highlight'] }}">{!! $titleHtml !!}</h1>
            @if ($h['subtitle'] !== '')<p class="eh-lead" data-tx>{{ $h['subtitle'] }}</p>@endif
            <div class="eh-hero-cta">
                @if ($h['cta1_label'] !== '' && $h['cta1_url'] !== '')
                    <a class="eh-btn eh-btn-primary eh-btn-lg" href="{{ $h['cta1_url'] }}"><span data-tx>{{ $h['cta1_label'] }}</span> <i class="fa-solid fa-arrow-right"></i></a>
                @endif
                @if ($h['cta2_label'] !== '' && $h['cta2_url'] !== '')
                    <a class="eh-btn eh-btn-lg" href="{{ $h['cta2_url'] }}"><i class="fa-solid fa-terminal"></i> <span data-tx>{{ $h['cta2_label'] }}</span></a>
                @endif
            </div>
            <dl class="eh-dh-trust">
                @foreach ($trust as $t)
                    <div><dt>{{ $t['value'] }}</dt><dd data-tx>{{ $t['label'] }}</dd></div>
                @endforeach
            </dl>
        </div>

        <div class="eh-dh-card" data-deploy>
            @if (($billingState ?? 'empty') !== 'ready')
                @include('nexora.home._plans_state')
            @else
                <div class="eh-dh-card-head">
                    <span class="eh-dh-step">1</span>
                    <b data-tx>Choose your game</b>
                </div>
                <div class="eh-dh-games" role="tablist" aria-label="Games">
                    @foreach ($deployCats as $i => $cat)
                        @php $catImg = $cat['image'] ?: (($cat['items'][0]['image'] ?? '') ?: ($cat['items'][0]['egg']['image'] ?? '')); @endphp
                        <button type="button" role="tab" class="eh-dh-game {{ $i === 0 ? 'is-on' : '' }}" data-deploy-cat="{{ $cat['id'] }}" aria-selected="{{ $i === 0 ? 'true' : 'false' }}">
                            <span class="eh-dh-game-img" @if ($catImg) style="background-image:url('{{ $catImg }}')" @endif>@if (! $catImg)<i class="fa-solid fa-{{ $cat['icon'] ?: 'gamepad' }}"></i>@endif</span>
                            <span class="eh-dh-game-name" data-tx>{{ $cat['name'] }}</span>
                        </button>
                    @endforeach
                </div>
                <div class="eh-dh-card-head">
                    <span class="eh-dh-step">2</span>
                    <b data-tx>Pick a plan</b>
                </div>
                @foreach ($deployCats as $i => $cat)
                    <div class="eh-dh-plans" data-deploy-panel="{{ $cat['id'] }}" @if ($i !== 0) hidden @endif role="radiogroup" aria-label="{{ $cat['name'] }}">
                        @foreach (array_slice($cat['items'], 0, 4) as $j => $p)
                            @php
                                $pm = $perMonthOf($p);
                                $url = \Pterodactyl\Nexora\Website::orderUrl((int) $cat['id'], (int) $p['id'], $signedIn);
                                $priceText = $pm !== null ? \Pterodactyl\Nexora\Website::price($pm, $currency) : \Pterodactyl\Nexora\Website::price((int) (array_values($p['prices'])[0] ?? 0), $currency);
                            @endphp
                            <label class="eh-dh-plan {{ $p['sold_out'] ? 'is-out' : '' }}">
                                <input type="radio" name="eh-deploy-{{ $cat['id'] }}" value="{{ $p['id'] }}" data-url="{{ $p['sold_out'] ? '' : $url }}" data-price="{{ $priceText }}" data-name="{{ $p['name'] }}" @if ($j === 0 && ! $p['sold_out']) checked @endif @if ($p['sold_out']) disabled @endif>
                                <span class="eh-dh-plan-main">
                                    <b data-tx>{{ $p['name'] }}</b>
                                    <small>{{ $mem((int) $p['memory']) }} RAM · {{ $cpu((int) $p['cpu']) }} · {{ $mem((int) $p['disk']) }} NVMe</small>
                                </span>
                                @if ($p['sold_out'])
                                    <span class="eh-dh-plan-price is-out" data-tx>Sold out</span>
                                @else
                                    <span class="eh-dh-plan-price"><b>{{ $priceText }}</b><small data-tx>{{ $pm !== null ? '/mo' : '' }}</small></span>
                                @endif
                            </label>
                        @endforeach
                        @if (count($cat['items']) > 4)
                            <a class="eh-dh-more" href="#plans"><span data-tx="See all {n} plans" data-tx-vars="{{ json_encode(['n' => (string) count($cat['items'])]) }}">See all {{ count($cat['items']) }} plans</span> <i class="fa-solid fa-arrow-down"></i></a>
                        @endif
                    </div>
                @endforeach
                <div class="eh-dh-foot">
                    <div class="eh-dh-total">
                        <small data-tx>Your plan</small>
                        <b data-deploy-price>&nbsp;</b>
                    </div>
                    <a class="eh-btn eh-btn-primary eh-btn-lg" data-deploy-go href="#plans"><span data-tx>Deploy now</span> <i class="fa-solid fa-arrow-right"></i></a>
                </div>
                <p class="eh-dh-note"><i class="fa-solid fa-bolt"></i> <span data-tx>Set up automatically right after payment.</span></p>
            @endif
        </div>
    </div>
</section>
