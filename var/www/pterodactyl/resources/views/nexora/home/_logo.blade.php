{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:cab425c15d --}}
{{-- Brand logo: the light mode logo (Theme Editor → Brand) replaces the dark one while light mode is on.
     Without an uploaded logo the Brand Name Style may show an initials / icon badge or nothing (only the name). --}}
@php($bm = $brandMark ?? null)
@if ($bm && $bm['mark'] === 'initials')
    <i class="nx-brandmark" aria-hidden="true">{{ $bm['initials'] }}</i>
@elseif ($bm && $bm['mark'] === 'icon')
    <i class="nx-brandmark" aria-hidden="true"><i class="fa-solid fa-{{ $bm['icon'] }} nx-fa"></i></i>
@elseif ($bm && $bm['mark'] === 'none')
@elseif (! empty($logoLight))
    <img class="eh-logo-dark" src="{{ $logo }}" alt="" width="34" height="34"><img class="eh-logo-light" src="{{ $logoLight }}" alt="" width="34" height="34">
@else
    <img src="{{ $logo }}" alt="" width="34" height="34">
@endif
