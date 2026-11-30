{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:1225d70206 --}}
{{-- Nexora Billing Module: Paddle checkout page (/nexora/billing/paddle?_ptxn=txn_…).
     Paddle.js opens the checkout overlay of the transaction in the address by itself. --}}
<!DOCTYPE html>
<html lang="en" class="{{ $mode === 'dark' ? 'dark' : '' }}" data-nx-mode="{{ $mode }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>Checkout · {{ $name }}</title>
    <link rel="stylesheet" href="/nexora/fontawesome/all.min.css?v=6.5.1">
    <style>:root{--background:#07090f;--foreground:#eef2ff;--card:#0d1220;--border:#1f2a40;--muted-foreground:#8a94ab;--primary:#7c5cff;--radius:12px}</style>
    <style>{!! $css !!}</style>
    <style>
        *{box-sizing:border-box}html,body{height:100%;margin:0}
        body{display:grid;place-items:center;background:var(--background);color:var(--foreground);font-family:var(--nx-font,'Plus Jakarta Sans'),system-ui,sans-serif}
        .box{display:flex;flex-direction:column;align-items:center;gap:14px;padding:30px;text-align:center}
        .spin{width:44px;height:44px;border-radius:50%;border:3px solid color-mix(in oklab,var(--primary) 25%,transparent);border-top-color:var(--primary);animation:s 1s linear infinite}
        @keyframes s{to{transform:rotate(360deg)}}
        p{margin:0;color:var(--muted-foreground);font-size:14px}
        a{color:var(--primary);font-size:14px;font-weight:600;text-decoration:none}
    </style>
</head>
<body>
<div class="box">
    <div class="spin" aria-hidden="true"></div>
    <b>Opening the secure checkout…</b>
    <p>Payments are processed by Paddle, our reseller and merchant of record.</p>
    <a href="{{ $cancel }}"><i class="fa-solid fa-arrow-left"></i> Back to {{ $name }}</a>
</div>
<script src="https://cdn.paddle.com/paddle/v2/paddle.js"></script>
<script>
    (function () {
        var success = @json($success), cancel = @json($cancel), done = false;
        if (!window.Paddle) { document.querySelector('b').textContent = 'The checkout could not be loaded.'; return; }
        @if ($sandbox)
            Paddle.Environment.set('sandbox');
        @endif
        Paddle.Initialize({
            token: @json($token),
            checkout: { settings: { displayMode: 'overlay', theme: @json($mode), allowLogout: false } },
            eventCallback: function (e) {
                if (e && e.name === 'checkout.completed') { done = true; setTimeout(function () { location.href = success; }, 1200); }
                if (e && e.name === 'checkout.closed' && !done) { location.href = cancel; }
            }
        });
    })();
</script>
</body>
</html>
