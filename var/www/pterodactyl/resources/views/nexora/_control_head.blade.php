{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:21fbf8ba43 --}}
{{-- Shared <head> bits for the standalone control / licence / disabled pages (theme colours, no login).
     The page sets $nxCss, $nxName, $nxMode and $nxLogo in a @php block before <!DOCTYPE>. --}}
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<link rel="stylesheet" href="/nexora/fontawesome/all.min.css?v=6.5.1">
<style>:root{--background:#0b0b0d;--foreground:#ececf1;--card:#141418;--border:#2a2a30;--muted-foreground:#9aa0aa;--primary:#eab308;--primary-foreground:#111;--radius:14px}</style>
<style>{!! $nxCss !!}</style>
<style>
    *{box-sizing:border-box}html,body{margin:0}
    body{min-height:100vh;background:var(--background);color:var(--foreground);
        font-family:var(--nx-font,'Plus Jakarta Sans'),system-ui,-apple-system,'Segoe UI',sans-serif;
        display:flex;align-items:flex-start;justify-content:center;padding:48px 18px 60px;line-height:1.5}
    .wrap{width:100%;max-width:560px}
    .card{background:var(--card);border:1px solid var(--nx-line,var(--border));border-radius:calc(var(--radius) + 4px);overflow:hidden;
        box-shadow:0 30px 80px -30px rgba(0,0,0,.7)}
    .card + .card{margin-top:16px}
    .pad{padding:22px 24px}
    h1{margin:0;font-size:22px;font-weight:800;letter-spacing:-.02em}
    h2{margin:0 0 14px;font-size:15px;font-weight:700}
    p{margin:0 0 10px;color:var(--muted-foreground);font-size:14px}
    .muted{color:var(--muted-foreground)}
    .brand{display:flex;align-items:center;gap:12px;margin-bottom:26px;justify-content:center}
    .brand img{height:34px;width:auto}
    .brand span{font-size:18px;font-weight:800}
    .state{display:flex;align-items:center;gap:16px;padding:22px 24px}
    .dot{flex:none;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;font-size:20px;color:#fff}
    .ok .dot{background:#16a34a;box-shadow:0 0 0 6px rgba(22,163,74,.16)}
    .bad .dot{background:#dc2626;box-shadow:0 0 0 6px rgba(220,38,38,.16)}
    .state b{display:block;font-size:18px;font-weight:800}
    .state small{color:var(--muted-foreground);font-size:13px}
    .rows{border-top:1px solid var(--nx-line,var(--border))}
    .row{display:flex;justify-content:space-between;gap:16px;padding:11px 24px;border-bottom:1px solid var(--nx-line,var(--border));font-size:13.5px}
    .row:last-child{border-bottom:0}
    .row span{color:var(--muted-foreground)}
    .row b{font-weight:700;text-align:right;word-break:break-word}
    .row code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12.5px}
    .pill{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:800;letter-spacing:.03em}
    .pill.g{background:rgba(22,163,74,.16);color:#22c55e}.pill.r{background:rgba(220,38,38,.16);color:#f87171}.pill.y{background:rgba(234,179,8,.16);color:#eab308}
    label{display:block;font-size:12px;font-weight:700;margin:0 0 6px;letter-spacing:.02em}
    input,textarea,select{width:100%;background:var(--background);color:var(--foreground);border:1px solid var(--nx-line,var(--border));
        border-radius:10px;padding:11px 13px;font:inherit;font-size:14px;outline:0}
    select{appearance:auto;height:44px}
    input[type=file]{padding:9px 11px}
    input:focus,textarea:focus,select:focus{border-color:color-mix(in oklab,var(--primary) 60%,transparent);box-shadow:0 0 0 3px color-mix(in oklab,var(--primary) 18%,transparent)}
    textarea{min-height:76px;resize:vertical}
    .field + .field{margin-top:14px}
    .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 20px;border:0;border-radius:11px;
        font:inherit;font-weight:800;font-size:14px;cursor:pointer;text-decoration:none}
    .btn.p{background:var(--primary);color:var(--primary-foreground)}
    .btn.d{background:#dc2626;color:#fff}.btn.ghost{background:transparent;color:var(--muted-foreground);border:1px solid var(--nx-line,var(--border))}
    .btn.full{width:100%}
    .note{margin:0;font-size:12.5px;color:var(--muted-foreground)}
    .flash{margin:0 0 16px;padding:11px 14px;border-radius:11px;font-size:13.5px;font-weight:600}
    .flash.ok{background:rgba(22,163,74,.14);color:#22c55e;border:1px solid rgba(22,163,74,.35)}
    .flash.err{background:rgba(220,38,38,.14);color:#f87171;border:1px solid rgba(220,38,38,.35)}
    .foot{margin-top:22px;text-align:center;font-size:12px;color:var(--muted-foreground)}
    .foot a{color:var(--muted-foreground)}
    .warn{margin:0 0 16px;padding:11px 14px;border-radius:11px;font-size:13px;font-weight:600;background:rgba(234,179,8,.12);color:#eab308;border:1px solid rgba(234,179,8,.35)}
    hr{border:0;border-top:1px solid var(--nx-line,var(--border));margin:20px 0}
</style>
