{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:1b82ca4174 --}}
{{-- Logo of a game (egg): uploaded logo, official logo of its software, the built-in tile, or a plain icon. --}}
@php
    $k = $egg['kind'] ?? null;
@endphp
@if (! empty($egg['logo']))
    <img src="{{ $egg['logo'] }}" alt="" loading="lazy">
@elseif (is_array($k) && ! empty($k['official']))
    <img src="{{ $k['official'] }}" alt="" loading="lazy">
@elseif (is_array($k))
    <span class="eh-kind" style="--k-from:{{ $k['from'] ?? '#6366f1' }};--k-to:{{ $k['to'] ?? '#22d3ee' }}"><i class="{{ ! empty($k['brand']) ? 'fa-brands' : 'fa-solid' }} fa-{{ $k['icon'] ?? 'gamepad' }}"></i></span>
@else
    <span class="eh-kind"><i class="fa-solid fa-gamepad"></i></span>
@endif
