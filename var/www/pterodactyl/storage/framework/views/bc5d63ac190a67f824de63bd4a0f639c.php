<!DOCTYPE html>

<html lang="<?php echo e(str_replace('_', '-', app()->getLocale())); ?>" <?php $__currentLoopData = $theme->htmlAttributes(); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $attribute => $value): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?><?php echo e($attribute); ?>="<?php echo e($value); ?>" <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>>
    <head>
        <title><?php echo e(\Pterodactyl\Nexora\Seo::title()); ?></title>

        <?php $__env->startSection('meta'); ?>
            <meta charset="utf-8">
            <meta http-equiv="X-UA-Compatible" content="IE=edge">
            <meta content="width=device-width, initial-scale=1" name="viewport">
            <meta name="csrf-token" content="<?php echo e(csrf_token()); ?>">
            <?php echo \Pterodactyl\Nexora\Seo::robots(); ?>

            
            <?php if (! ($extensionHead->replaces('link', 'apple-touch-icon') || \Pterodactyl\Nexora\Seo::hasFavicon())): ?>
                <link rel="apple-touch-icon" sizes="180x180" href="<?php echo e($siteConfiguration['logo'] ?? '/favicons/apple-touch-icon.png'); ?>">
            <?php endif; ?>
            <?php if (! ($extensionHead->replaces('link', 'icon') || \Pterodactyl\Nexora\Seo::hasFavicon())): ?>
                <?php if(isset($siteConfiguration['logo'])): ?>
                    <link rel="icon" href="<?php echo e($siteConfiguration['logo']); ?>">
                <?php else: ?>
                    <link rel="icon" type="image/svg+xml" href="/favicons/favicon.svg">
                    <link rel="icon" type="image/png" href="/favicons/favicon-32x32.png" sizes="32x32">
                    <link rel="icon" type="image/png" href="/favicons/favicon-16x16.png" sizes="16x16">
                <?php endif; ?>
            <?php endif; ?>
            <?php if (! ($extensionHead->replaces('link', 'manifest'))): ?>
                <link rel="manifest" href="/favicons/manifest.json">
            <?php endif; ?>
            <?php if (! ($extensionHead->replaces('link', 'mask-icon'))): ?>
                <link rel="mask-icon" href="/favicons/safari-pinned-tab.svg" color="#3d7bfd">
            <?php endif; ?>
            <?php if (! ($extensionHead->replaces('link', 'shortcut icon') || \Pterodactyl\Nexora\Seo::hasFavicon())): ?>
                <link rel="shortcut icon" href="<?php echo e($siteConfiguration['logo'] ?? '/favicons/favicon.ico'); ?>">
            <?php endif; ?>
            <?php if (! ($extensionHead->replaces('meta', 'msapplication-config'))): ?>
                <meta name="msapplication-config" content="/favicons/browserconfig.xml">
            <?php endif; ?>
            
            <?php if (! ($extensionHead->replaces('meta', 'theme-color'))): ?>
                <meta name="theme-color" content="#0e4688" data-theme-token>
            <?php endif; ?>
            <?php echo e($extensionHead); ?>

        <?php echo $__env->yieldSection(); ?>

        
        <?php $__env->startSection('user-data'); ?>
            <?php if(!is_null(Auth::user())): ?>
                <script>
                    window.PterodactylUser = <?php echo json_encode(Auth::user()->toVueObject(), 15, 512) ?>;
                </script>
            <?php endif; ?>
            <?php if(!empty($siteConfiguration)): ?>
                <script>
                    window.SiteConfiguration = <?php echo json_encode($siteConfiguration, 15, 512) ?>;
                </script>
            <?php endif; ?>
        <?php echo $__env->yieldSection(); ?>

        
        <?php if($theme->systemScheme): ?>
            <script>
                (function (root) {
                    var scheme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
                    root.className = scheme;
                    if (window.SiteConfiguration && window.SiteConfiguration.theme) {
                        window.SiteConfiguration.theme.scheme = scheme;
                    }
                })(document.documentElement);
            </script>
        <?php endif; ?>

        
        <style id="theme-settings"><?php echo $theme->style(); ?></style>

        <?php echo $__env->yieldContent('assets'); ?>
        <?php echo $asset->css($asset::STYLESHEET_ENTRY); ?>

        <?php if($theme->stylesheet !== null): ?>
            <link rel="stylesheet" href="<?php echo e($theme->stylesheet); ?>">
        <?php endif; ?>
        <?php echo $asset->cssImports('resources/scripts/index.tsx'); ?>


        
        <?php echo $asset->importMap(); ?>

        <?php $__currentLoopData = $theme->modulePreloads(); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $entry): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
            <link rel="modulepreload" href="<?php echo e($entry); ?>">
        <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
        <?php echo $__env->make('nexora.head', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?>
    </head>
    <body class="<?php echo e($css['body'] ?? 'bg-background'); ?>">
        <?php $__env->startSection('content'); ?>
            <?php echo $__env->yieldContent('above-container'); ?>
            <?php echo $__env->yieldContent('container'); ?>
            <?php echo $__env->yieldContent('below-container'); ?>
        <?php echo $__env->yieldSection(); ?>
        <?php $__env->startSection('scripts'); ?>
            <?php echo $asset->js('resources/scripts/index.tsx'); ?>

        <?php echo $__env->yieldSection(); ?>
    </body>
</html>
<?php /**PATH /var/www/pterodactyl/resources/views/templates/wrapper.blade.php ENDPATH**/ ?>