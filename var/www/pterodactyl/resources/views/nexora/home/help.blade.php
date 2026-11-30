{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:f0b9f6ab75 --}}
{{-- 1.8.38 Help Center addon (Theme Editor -> Addons -> Help Center): the knowledge base on /home/help and one
     article on /home/help/<slug>, in the design of the website. Search runs in the browser (home.js). --}}
@extends('nexora.home.layout', ['isHome' => false])

@section('content')
<section class="eh-page-hero eh-kb-hero">
    <div class="eh-hero-grid" aria-hidden="true"></div>
    <div class="eh-wrap">
        @if ($article)
            <nav class="eh-kb-crumbs" aria-label="Breadcrumb">
                <a href="/home/help"><i class="fa-solid fa-book-open"></i> <span data-tx>{{ $kbTitle }}</span></a>
                @if ($articleCat)<i class="fa-solid fa-chevron-right"></i><a href="/home/help#{{ $articleCat['id'] }}" data-tx>{{ $articleCat['title'] }}</a>@endif
            </nav>
            <h1 data-tx>{{ $article['title'] }}</h1>
            <p class="eh-kb-meta">
                <span><i class="fa-regular fa-clock"></i> <span data-tx="{n} min read" data-tx-vars="{{ json_encode(['n' => (string) $article['minutes']]) }}">{{ $article['minutes'] }} min read</span></span>
                <span><i class="fa-regular fa-calendar"></i> {{ \Carbon\CarbonImmutable::parse($article['updated'])->format('M j, Y') }}</span>
            </p>
        @else
            <span class="eh-pill"><span class="eh-pill-dot"></span><span data-tx>Knowledge base</span></span>
            <h1 data-tx>{{ $kbTitle }}</h1>
            @if ($kbSubtitle !== '')<p data-tx>{{ $kbSubtitle }}</p>@endif
        @endif
        @if ($kbSearch)
            <div class="eh-kb-search" data-kb-search role="search">
                <i class="fa-solid fa-magnifying-glass"></i>
                <input class="eh-input" type="search" data-kb-q value="{{ $kbQuery }}" autocomplete="off" data-tx-ph placeholder="Search the Help Center…" aria-label="Search the Help Center">
                <kbd>/</kbd>
                <div class="eh-kb-results" data-kb-results hidden></div>
            </div>
            <script type="application/json" data-kb-index>@json($kbIndex)</script>
        @endif
    </div>
</section>

@if ($article)
    <section class="eh-sec eh-sec-page eh-kb-article">
        <div class="eh-wrap eh-kb-layout">
            <article class="eh-prose" data-kb-body>{!! $article['html'] !!}</article>
            <aside class="eh-kb-side">
                <nav class="eh-kb-toc" data-kb-toc hidden aria-label="On this page"><b data-tx>On this page</b></nav>
                @if ($articleCat && count($articleCat['articles']) > 1)
                    <div class="eh-kb-related">
                        <b data-tx>In this category</b>
                        @foreach ($articleCat['articles'] as $a)
                            @continue($a['slug'] === $article['slug'])
                            <a href="/home/help/{{ $a['slug'] }}" data-tx>{{ $a['title'] }}</a>
                        @endforeach
                    </div>
                @endif
            </aside>
        </div>
        <div class="eh-wrap">
            <div class="eh-kb-help">
                <div>
                    <b data-tx>Did not find what you were looking for?</b>
                    <span data-tx>Our team is happy to help.</span>
                </div>
                <div class="eh-kb-help-actions">
                    <a class="eh-btn eh-btn-ghost" href="/home/help"><i class="fa-solid fa-arrow-left"></i> <span data-tx>All articles</span></a>
                    @if ($kbContact['label'] !== '' && $kbContact['url'] !== '')
                        <a class="eh-btn eh-btn-primary" href="{{ $kbContact['url'] }}" @if (str_starts_with($kbContact['url'], 'http')) target="_blank" rel="noopener" @endif><i class="fa-solid fa-headset"></i> <span data-tx>{{ $kbContact['label'] }}</span></a>
                    @endif
                </div>
            </div>
        </div>
    </section>
@else
    <section class="eh-sec eh-sec-page">
        <div class="eh-wrap">
            @if (count($kbPopular))
                <div class="eh-kb-pop">
                    <h2 data-tx>Popular articles</h2>
                    <div class="eh-kb-list is-grid">
                        @foreach ($kbPopular as $a)
                            <a class="eh-kb-item" href="/home/help/{{ $a['slug'] }}"><i class="fa-solid fa-star"></i><span data-tx>{{ $a['title'] }}</span><i class="fa-solid fa-arrow-right"></i></a>
                        @endforeach
                    </div>
                </div>
            @endif
            @if (! count($kbCats))
                <div class="eh-empty"><i class="fa-solid fa-book-open"></i><b data-tx>No articles yet</b><span data-tx>Check back in a little while.</span></div>
            @endif
            <div class="eh-kb-cats">
                @foreach ($kbCats as $cat)
                    <section class="eh-kb-block" id="{{ $cat['id'] }}">
                        <header>
                            <span class="eh-kb-cat-ico"><i class="fa-solid fa-{{ $cat['icon'] }}"></i></span>
                            <div>
                                <h2 data-tx>{{ $cat['title'] }}</h2>
                                @if ($cat['text'] !== '')<p data-tx>{{ $cat['text'] }}</p>@endif
                            </div>
                            <small>{{ count($cat['articles']) }}</small>
                        </header>
                        <div class="eh-kb-list">
                            @foreach ($cat['articles'] as $a)
                                <a class="eh-kb-item" href="/home/help/{{ $a['slug'] }}"><i class="fa-regular fa-file-lines"></i><span data-tx>{{ $a['title'] }}</span><i class="fa-solid fa-arrow-right"></i></a>
                            @endforeach
                        </div>
                    </section>
                @endforeach
            </div>
            @if ($kbContact['label'] !== '' && $kbContact['url'] !== '')
                <div class="eh-kb-help">
                    <div><b data-tx>Still need help?</b><span data-tx>Our team is happy to help.</span></div>
                    <a class="eh-btn eh-btn-primary" href="{{ $kbContact['url'] }}" @if (str_starts_with($kbContact['url'], 'http')) target="_blank" rel="noopener" @endif><i class="fa-solid fa-headset"></i> <span data-tx>{{ $kbContact['label'] }}</span></a>
                </div>
            @endif
        </div>
    </section>
@endif
@endsection
