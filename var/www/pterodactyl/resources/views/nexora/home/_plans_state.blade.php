{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:55f0da793d --}}
{{-- Nexora /home: why no plans are shown (1.8.47). $billingState: off = Billing Module switched off, empty = nothing for sale. nx-wm: nexora/home-plans-state --}}
@php $st = $billingState ?? 'empty'; @endphp
<div class="eh-pstate" data-state="{{ $st }}" data-reveal>
    <span class="eh-pstate-ico"><i class="fa-solid fa-{{ $st === 'off' ? 'plug-circle-xmark' : 'box-open' }}"></i></span>
    <div class="eh-pstate-text">
        @if ($st === 'off')
            <b data-tx>Plans are not available yet</b>
            <span data-tx>The administrator needs to enable the Billing Module before plans can be shown here.</span>
        @else
            <b data-tx>No plans available right now</b>
            <span data-tx>There are no plans for sale at the moment. Please check back soon.</span>
        @endif
    </div>
    @if (! empty($isAdmin))
        <a class="eh-btn eh-btn-soft" href="/?billing=admin">
            <i class="fa-solid fa-{{ $st === 'off' ? 'power-off' : 'plus' }}"></i>
            <span>{{ $st === 'off' ? 'Enable the Billing Module' : 'Add plans' }}</span>
        </a>
    @endif
</div>
