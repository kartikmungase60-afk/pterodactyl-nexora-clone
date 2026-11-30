{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:839ab5e78e --}}
{{-- Nexora theme error page (404). Falls back to a plain page when the theme is not installed. --}}
@if (view()->exists('nexora.error'))
    @include('nexora.error', ['code' => 404])
@else
<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Error 404</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0d12;color:#e5e7eb;font-family:system-ui,sans-serif;text-align:center}a{color:#93c5fd}</style></head>
<body><div><h1 style="font-size:64px;margin:0">404</h1><p><a href="/">Back to the panel</a></p></div></body></html>
@endif
