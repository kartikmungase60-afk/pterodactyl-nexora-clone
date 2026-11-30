{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:514991ec1a --}}
{{-- Nexora 1.8.41: PayPal sends the buyer of a premium addon back here (/nexora/premium/thanks?ref=NX-XXXX-XXXX). --}}
<!DOCTYPE html>
<html lang="en" class="dark" data-nx-mode="dark">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $order ? 'Payment successful' : 'Order not found' }} · {{ $name }}</title>
    <meta name="robots" content="noindex, nofollow">
    <style>:root{--background:#07090f;--foreground:#eef2ff;--card:#0d1220;--border:#1f2a40;--muted-foreground:#8a94ab;--primary:#7c5cff}</style>
    <style>{!! $css !!}</style>
    <style>
        body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--background); color: var(--foreground); font: 15px/1.6 var(--nx-font, system-ui), system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; -webkit-font-smoothing: antialiased; }
        .pt { width: min(620px, 100% - 32px); margin: 48px 0; }
        .pt-card { padding: 34px 34px 28px; border: 1px solid var(--border); border-radius: 20px; background: var(--card); }
        .pt-mark { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 16px; background: color-mix(in oklab, #22c55e 16%, transparent); color: #22c55e; }
        .pt-mark.is-warn { background: color-mix(in oklab, #f59e0b 16%, transparent); color: #f59e0b; }
        .pt h1 { margin: 20px 0 6px; font-size: 28px; line-height: 1.2; letter-spacing: -.02em; }
        .pt-lead { margin: 0; color: var(--muted-foreground); }
        .pt-ref { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 24px 0 0; padding: 14px 14px 14px 18px; border: 1px solid var(--border); border-radius: 14px; background: color-mix(in oklab, var(--foreground) 3%, transparent); }
        .pt-ref small { display: block; color: var(--muted-foreground); font-size: 12px; text-transform: uppercase; letter-spacing: .08em; }
        .pt-ref b { font: 600 19px/1.3 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; letter-spacing: .04em; }
        .pt-ref button { flex: none; height: 36px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: transparent; color: var(--foreground); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
        .pt-item { display: flex; justify-content: space-between; gap: 12px; margin-top: 12px; padding: 0 4px; color: var(--muted-foreground); font-size: 13.5px; }
        .pt-item b { color: var(--foreground); font-weight: 600; }
        .pt h2 { margin: 28px 0 12px; font-size: 15px; letter-spacing: -.01em; }
        .pt ol { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; counter-reset: s; }
        .pt li { position: relative; padding-left: 38px; color: color-mix(in oklab, var(--foreground) 84%, transparent); font-size: 14px; counter-increment: s; }
        .pt li::before { content: counter(s); position: absolute; left: 0; top: 0; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 7px; background: color-mix(in oklab, var(--primary) 16%, transparent); color: var(--primary); font-size: 12px; font-weight: 700; }
        .pt li b { color: var(--foreground); }
        .pt-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 28px; }
        .pt-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 44px; padding: 0 20px; border: 1px solid var(--border); border-radius: 12px; color: var(--foreground); font-weight: 600; font-size: 14px; text-decoration: none; }
        .pt-btn.is-main { border-color: transparent; background: var(--primary); color: #fff; }
        .pt-note { margin: 18px 4px 0; color: var(--muted-foreground); font-size: 12.5px; }
        @media (max-width: 520px) { .pt-card { padding: 26px 20px 22px; } .pt-btn { width: 100%; } }
    </style>
</head>
<body>
<main class="pt">
    <div class="pt-card">
        @if ($order)
            <span class="pt-mark" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></span>
            <h1>Payment successful</h1>
            <p class="pt-lead">Thank you for buying <b>{{ $order['name'] }}</b>. Open a ticket on Pteromarket and we send you your addon package, made for this panel. No license key needed: it runs with your Nexora license.</p>

            <div class="pt-ref">
                <div>
                    <small>Your order</small>
                    <b id="pt-ref">{{ $order['ref'] }}</b>
                </div>
                <button type="button" id="pt-copy">Copy</button>
            </div>
            <div class="pt-item"><span>{{ $order['name'] }}</span><b>${{ $order['price'] }} {{ $order['currency'] ?? 'USD' }} · lifetime</b></div>

            <h2>What happens next</h2>
            <ol>
                <li>Open a ticket on <b>pteromarket.com</b> (button below).</li>
                <li>Paste your order <b>{{ $order['ref'] }}</b>, your panel address <b>{{ $panel }}</b> and the PayPal email you paid with.</li>
                <li>We check the payment and reply with your addon package (a .zip with the source and a README).</li>
                <li>Admin → Extensions → <b>Nexora Premium Addons</b> → <b>Upload Addon</b>: choose the zip. Done in seconds.</li>
            </ol>

            <div class="pt-actions">
                <a class="pt-btn is-main" href="{{ $ticket }}" target="_blank" rel="noopener">Open a ticket on Pteromarket</a>
                <a class="pt-btn" href="/panel/extensions?nexora=premium">See your orders</a>
            </div>
            <p class="pt-note">A copy of this message is in your notifications. Keep your order number: it is your proof of purchase.</p>
        @else
            <span class="pt-mark is-warn" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"/><path d="M12 17h.01"/><circle cx="12" cy="12" r="9"/></svg></span>
            <h1>We could not find this order</h1>
            <p class="pt-lead">If you paid, don't worry: open a ticket on Pteromarket with the PayPal receipt{{ $ref !== '' ? ' and the code ' . $ref : '' }} and we send you your addon package.</p>
            <div class="pt-actions">
                <a class="pt-btn is-main" href="{{ $ticket }}" target="_blank" rel="noopener">Open a ticket on Pteromarket</a>
                <a class="pt-btn" href="/panel/extensions?nexora=premium">Back to Nexora Premium</a>
            </div>
        @endif
    </div>
</main>
<script>
    (function () {
        var b = document.getElementById('pt-copy'), r = document.getElementById('pt-ref');
        if (!b || !r) return;
        b.addEventListener('click', function () {
            var t = r.textContent.trim();
            (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { b.textContent = 'Copied'; }, function () {
                var range = document.createRange(); range.selectNodeContents(r); var s = getSelection(); s.removeAllRanges(); s.addRange(range);
            });
        });
    })();
</script>
</body>
</html>
