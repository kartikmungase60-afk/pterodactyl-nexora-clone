

<?php
    $nxAppS = app(\Pterodactyl\Nexora\NexoraSettings::class)->all();
    $nxAppOn = ($nxAppS['app_enabled'] ?? '0') === '1';
?>
<?php if($nxAppOn): ?>
    <?php
        $nxAppIcons = \Pterodactyl\Nexora\AppIcons::urls($nxAppS);
        $nxAppName = \Pterodactyl\Nexora\AppIcons::name($nxAppS);
        $nxAppButton = ($nxAppS['app_topbar_button'] ?? '0') === '1';
    ?>
    <link rel="manifest" href="/nexora-app.webmanifest?v=<?php echo e(\Pterodactyl\Nexora\AppIcons::stamp($nxAppS)); ?>" data-nexora-app>
    <meta name="theme-color" content="<?php echo e(\Pterodactyl\Nexora\AppIcons::color($nxAppS)); ?>">
    <meta name="application-name" content="<?php echo e($nxAppName); ?>">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta name="apple-mobile-web-app-title" content="<?php echo e(\Pterodactyl\Nexora\AppIcons::shortName($nxAppS)); ?>">
    <link rel="apple-touch-icon" sizes="180x180" href="<?php echo e($nxAppIcons['apple-180']); ?>" data-nexora-app>
    <script>
        (function () {
            // 1.80.0: the panel's own head has a manifest of its own (/favicons/manifest.json, named "Pterodactyl").
            // Browsers only read the FIRST manifest of a page, so the Nexora app was never offered for install, or
            // was installed with the panel's name and icon. Only the Nexora manifest and icon are kept.
            var keep = function (el) { return el.hasAttribute('data-nexora-app'); };
            document.querySelectorAll('link[rel="manifest"], link[rel="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"]').forEach(function (el) {
                if (!keep(el)) el.parentNode.removeChild(el);
            });
            // Chrome / Edge show their own install icon in the address bar. Only when the admin also turned on the
            // top bar button is the prompt kept (and the browser's own mini prompt silenced) for that button.
            var nxButton = <?php echo e($nxAppButton ? 'true' : 'false'); ?>;
            window.addEventListener('beforeinstallprompt', function (e) { if (!nxButton) return; e.preventDefault(); window.__nxInstall = e; window.dispatchEvent(new Event('nx-install-ready')); });
            window.addEventListener('appinstalled', function () { window.__nxInstall = null; window.dispatchEvent(new Event('nx-install-done')); });
            if ('serviceWorker' in navigator) window.addEventListener('load', function () { navigator.serviceWorker.register('/nexora-sw.js', { scope: '/' }).catch(function () {}); });
        })();
    </script>
<?php endif; ?>
<?php /**PATH /var/www/pterodactyl/resources/views/nexora/_app_head.blade.php ENDPATH**/ ?>