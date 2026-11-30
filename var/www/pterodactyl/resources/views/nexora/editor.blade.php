{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:90ded96986 --}}
<!DOCTYPE html>
<html class="dark" lang="en">
<head>
    <meta charset="utf-8">
    <title>Nexora Theme Editor</title>
    <link rel="icon" href="{{ ! empty($editor['values']['seo_favicon']) ? $editor['values']['seo_favicon'] : '/nexora/favicon.png' }}">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta name="robots" content="noindex">
    <script>
        // Opened inside the editor's own preview (a link to the editor in the panel): never an editor inside the editor.
        try { if (window.top !== window.self && window.top.location.pathname === '/nexora/editor') { window.location.replace('/'); } } catch (e) {}
    </script>
    <link rel="stylesheet" href="/nexora/fontawesome/all.min.css?v=6.5.1">
    <link rel="stylesheet" href="/nexora/preloader.css?v={{ @filemtime(public_path('nexora/preloader.css')) }}">
    <link rel="stylesheet" href="/nexora/editor.css?v={{ @filemtime(public_path('nexora/editor.css')) }}">
    @include('nexora.license')
</head>
<body>
<div id="nexora-editor">
    <nav id="rail" aria-label="Sections"></nav>
    <aside id="panel">
        <div class="search"><input id="search" type="search" placeholder="Search 300+ settings…  ( / )" autocomplete="off"></div>
        <div id="fields"></div>
        <div id="bar">
            <div class="bar-group">
                <button class="btn icon" id="btn-undo" title="Undo (Ctrl+Z)" aria-label="Undo" type="button" disabled><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></button>
                <button class="btn icon" id="btn-redo" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" type="button" disabled><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg></button>
            </div>
            <div class="bar-group">
                <button class="btn icon" id="btn-export" title="Export preset, backup or share code" aria-label="Export" type="button"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg></button>
                <button class="btn icon" id="btn-import" title="Import preset or backup (.json)" aria-label="Import" type="button"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/></svg></button>
                <button class="btn icon danger" id="btn-reset" title="Reset all settings to defaults" aria-label="Reset" type="button"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
            <button class="btn primary grow" id="btn-save" type="button">Save Changes</button>
        </div>
    </aside>
    <main id="preview">
        <div class="toolbar">
            <div class="devices">
                <button class="active" data-device="desktop" type="button">Desktop</button>
                <button data-device="tablet" type="button">Tablet</button>
                <button data-device="mobile" type="button">Mobile</button>
            </div>
            <div class="toolbar-right">
                <div class="devices" id="preview-theme" title="Preview in dark or light mode">
                    <button data-mode="dark" type="button" aria-label="Dark preview"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg></button>
                    <button data-mode="light" type="button" aria-label="Light preview"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button>
                </div>
                <div class="devices" id="auth-pages" hidden>
                    <button class="active" data-page="login" type="button">Sign in</button>
                    <button data-page="register" type="button">Sign up</button>
                </div>
                <div class="devices" id="cap-pages" hidden title="What the visitor sees">
                    <button class="active" data-cap="check" type="button">Check</button>
                    <button data-cap="blocked" type="button">Blocked</button>
                </div>
                <button class="btn icon" id="btn-refresh" type="button" title="Reload the preview" aria-label="Reload the preview"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg></button>
            </div>
        </div>
        <div class="frame-wrap"><iframe id="frame" src="/" title="Preview" allow="autoplay; encrypted-media"></iframe></div>
    </main>
</div>
<div id="toast" role="status"></div>
<script>window.NEXORA_EDITOR = @json($editor);</script>
<script src="/nexora/preloader.js?v={{ @filemtime(public_path('nexora/preloader.js')) }}"></script>
<script src="/nexora/editor.js?v={{ @filemtime(public_path('nexora/editor.js')) }}"></script>
</body>
</html>
