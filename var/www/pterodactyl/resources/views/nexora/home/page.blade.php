{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:578ae3c14c --}}
{{-- Nexora: All-in-One Website, a custom page (/home/<slug>), edited in Admin → Manage Website → Pages. --}}
@extends('nexora.home.layout', ['isHome' => false, 'pageTitle' => $page['title'] . ' · ' . $name])

@section('content')
<section class="eh-page-hero">
    <div class="eh-hero-grid" aria-hidden="true"></div>
    <div class="eh-wrap">
        <a class="eh-back" href="/home"><i class="fa-solid fa-arrow-left"></i> {{ $name }}</a>
        <h1>{{ $page['title'] }}</h1>
        @if ($page['updated'] !== '')<p>Last updated {{ $page['updated'] }}</p>@endif
    </div>
</section>
<section class="eh-sec eh-sec-page">
    <div class="eh-wrap">
        <article class="eh-prose">{!! $page['html'] !!}</article>
    </div>
</section>
@endsection
