{{--
Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
--}}
{{-- /dmca: copyright, anti-piracy and leak-reporting notice. Kept out of search engines (noindex + X-Robots-Tag + robots.txt). --}}
@php
    $store = rtrim((string) ($store ?? 'https://pteromarket.com'), '/');
    $report = $store . '/tickets';
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex">
    <meta name="googlebot" content="noindex, nofollow">
    <link rel="stylesheet" href="/nexora/fontawesome/all.min.css?v=6.5.1">
    <title>Copyright &amp; DMCA Notice</title>
    <style>
        *{box-sizing:border-box}html,body{height:100%;margin:0}
        body{background:#0a0a0c;color:#e8e8ef;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;
            display:flex;justify-content:center;padding:40px 20px;line-height:1.6}
        .wrap{width:100%;max-width:760px}
        .top{display:flex;align-items:center;gap:14px;margin-bottom:28px}
        .badge{width:52px;height:52px;border-radius:14px;display:grid;place-items:center;flex:none;
            background:rgba(124,92,255,.16);color:#a78bfa;font-size:22px}
        h1{margin:0;font-size:26px;font-weight:800;letter-spacing:-.02em}
        .top p{margin:2px 0 0;color:#9a95b0;font-size:13.5px}
        h2{margin:30px 0 10px;font-size:16px;font-weight:750;color:#c9bdf6}
        p,li{color:#cfcde0;font-size:14.5px}
        ul{margin:8px 0;padding-left:22px}
        li{margin:5px 0}
        .box{margin:14px 0;padding:16px 18px;border-radius:14px;background:rgba(124,92,255,.08);border:1px solid rgba(124,92,255,.28)}
        .warn{background:rgba(220,38,38,.09);border-color:rgba(220,38,38,.3)}
        .warn b{color:#fca5a5}
        .cta{display:inline-flex;align-items:center;gap:9px;margin-top:10px;padding:12px 22px;border-radius:12px;
            background:#7c5cff;color:#fff;text-decoration:none;font-weight:700;font-size:14.5px}
        .cta.ghost{background:transparent;border:1px solid rgba(124,92,255,.4);color:#c9bdf6}
        .row{display:flex;gap:12px;flex-wrap:wrap;margin-top:6px}
        code{background:#15151b;padding:2px 7px;border-radius:6px;font-size:13px;color:#d7d2ff}
        .foot{margin-top:36px;padding-top:18px;border-top:1px solid #1d1d26;color:#6f6a84;font-size:12.5px}
        a{color:#a78bfa}
    </style>
</head>
<body>
    <div class="wrap">
        <div class="top">
            <div class="badge"><i class="fa-solid fa-scale-balanced"></i></div>
            <div>
                <h1>Copyright &amp; DMCA Notice</h1>
                <p>Nexora Premium Pterodactyl Theme &mdash; &copy; Pteromarket.com. All rights reserved.</p>
            </div>
        </div>

        <p>This software (the &ldquo;Theme&rdquo;) is proprietary, commercial software owned by Pteromarket.com. It is
        <b>licensed, not sold</b>: one valid license permits use on one licensed Pterodactyl panel bound to one panel
        address. Possession of the files does not grant any right to use, copy or distribute them.</p>

        <h2>Distribution is strictly prohibited</h2>
        <p>Redistributing the Theme, in whole or in part, in <b>any file form and through any medium</b>, is strictly
        prohibited. This includes, without limitation:</p>
        <ul>
            <li>archives of any kind &mdash; <code>.zip</code>, <code>.tar</code>, <code>.tar.gz</code>, <code>.rar</code>, <code>.7z</code> and any other;</li>
            <li>individual source files, compiled or built assets, patches, diffs or partial copies;</li>
            <li>public or private code repositories, forks, mirrors, gists and snippets;</li>
            <li>file hosts, cloud drives, torrents, direct links, pastebins and CDNs;</li>
            <li>Discord servers, forums, chat groups, marketplaces and resale of any kind;</li>
            <li>&ldquo;nulled&rdquo;, cracked, leaked or otherwise unlicensed copies, and tools that produce them.</li>
        </ul>

        <h2>Tampering with the code is strictly prohibited</h2>
        <p>Removing, modifying, disabling, obfuscating, bypassing or circumventing any of the following is strictly
        prohibited and voids the license:</p>
        <ul>
            <li>the license verification and activation system;</li>
            <li>the anti-piracy / anti-leak protection and this notice;</li>
            <li>any copyright, ownership or author credit identifying Pteromarket.com;</li>
            <li>any code change made for the purpose of enabling unauthorized use, installation or distribution.</li>
        </ul>
        <p style="color:#9a95b0;font-size:13px">Licensed customers may still customize the Theme&rsquo;s appearance,
        layout, texts and features for their own panel, as described in the license agreement &mdash; as long as the
        protections and ownership notices above remain intact.</p>

        <div class="box warn">
            <b>Think a copy has been leaked?</b>
            <p style="margin:6px 0 0">If you have found the Theme being shared, resold or used without a valid license,
            please report it. Every report is reviewed, and confirmed leaks lead to license revocation and further
            action against the source.</p>
            <div class="row">
                <a class="cta" href="{{ $report }}" target="_blank" rel="noopener"><i class="fa-solid fa-flag"></i> Report a leak</a>
                <a class="cta ghost" href="{{ $store }}" target="_blank" rel="noopener"><i class="fa-solid fa-up-right-from-square"></i> Pteromarket.com</a>
            </div>
        </div>

        <h2>DMCA &amp; takedown requests</h2>
        <p>Pteromarket.com actively enforces its copyright. To submit a DMCA takedown request, or to report infringement
        of this Theme, open a ticket at <a href="{{ $report }}" target="_blank" rel="noopener">{{ $report }}</a> with the
        infringing URL, a description of the material, and your contact details. We respond to valid notices promptly.</p>

        <div class="foot">
            This page is a legal notice and is intentionally excluded from search engines. For the full terms, see the
            license agreement included with the Theme. &copy; Pteromarket.com.
        </div>
    </div>
</body>
</html>
