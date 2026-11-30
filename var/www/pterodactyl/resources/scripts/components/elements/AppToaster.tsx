/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:f0c48dece5
 */
/*
 * Nexora theme: the panel's notifications (sonner), styled by the theme and set up in
 * Theme Editor → Cards & Notifications (style, position, duration, time bar).
 */
import { useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import { getNexoraConfig } from '@/nexora/config';

const icon = (name: string) => <i className={`fa-solid fa-${name} nx-toast-glyph`} aria-hidden />;

function useMode(): 'dark' | 'light' {
    const read = () => (document.documentElement.getAttribute('data-nx-mode') === 'light' ? 'light' : 'dark');
    const [mode, setMode] = useState<'dark' | 'light'>(read);
    useEffect(() => {
        const obs = new MutationObserver(() => setMode(read()));
        obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-nx-mode'] });
        return () => obs.disconnect();
    }, []);
    return mode;
}

const AppToaster = () => {
    const t = getNexoraConfig().toasts;
    const mode = useMode();
    const duration = (t?.duration ?? 5) * 1000;

    return (
        <Toaster
            closeButton
            theme={mode}
            position={t?.position ?? 'top-right'}
            duration={duration}
            visibleToasts={4}
            gap={10}
            className={`nx-toaster is-${t?.style ?? 'glass'}${t?.progress === false ? '' : ' has-progress'}`}
            style={{ ['--nx-toast-duration' as string]: `${duration}ms` }}
            toastOptions={{
                unstyled: true,
                classNames: {
                    toast: 'nx-toast',
                    title: 'nx-toast-title',
                    description: 'nx-toast-desc',
                    closeButton: 'nx-toast-close',
                    actionButton: 'nx-toast-action',
                    cancelButton: 'nx-toast-cancel',
                    icon: 'nx-toast-icon',
                    error: 'is-error',
                    success: 'is-success',
                    warning: 'is-warning',
                    info: 'is-info',
                    loading: 'is-loading',
                },
            }}
            icons={{
                success: icon('circle-check'),
                error: icon('circle-exclamation'),
                warning: icon('triangle-exclamation'),
                info: icon('circle-info'),
                loading: <i className={'fa-solid fa-circle-notch fa-spin nx-toast-glyph'} aria-hidden />,
                close: <i className={'fa-solid fa-xmark'} aria-hidden />,
            }}
        />
    );
};

export default AppToaster;
