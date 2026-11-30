/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:28f68c8c9d
 */
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { t, useLang } from '@/nexora/i18n';

interface InstallEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const standalone = () =>
    window.matchMedia?.('(display-mode: standalone)').matches || (window.navigator as unknown as { standalone?: boolean }).standalone === true;

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/**
 * "Nexora Theme App" (Theme Editor → Addons). The panel itself is an installable web app: Chrome and
 * Edge show their own install icon in the address bar and open the panel in its own window.
 *
 * This component is only the OPTIONAL top bar button that does the same thing (install prompt, or the
 * Add to Home Screen help on iPhone / iPad). It is off by default and never offers a file download.
 */
export default function AppInstall() {
    useLang();
    const app = getNexoraConfig().app;
    const [event, setEvent] = useState<InstallEvent | null>(() => (window as unknown as { __nxInstall?: InstallEvent }).__nxInstall ?? null);
    const [installed, setInstalled] = useState<boolean>(() => standalone());
    const [help, setHelp] = useState(false);

    useEffect(() => {
        const ready = () => setEvent((window as unknown as { __nxInstall?: InstallEvent }).__nxInstall ?? null);
        const done = () => {
            setEvent(null);
            setInstalled(true);
        };
        window.addEventListener('nx-install-ready', ready);
        window.addEventListener('nx-install-done', done);
        return () => {
            window.removeEventListener('nx-install-ready', ready);
            window.removeEventListener('nx-install-done', done);
        };
    }, []);

    if (!app || !app.showButton) return null;
    if (installed && app.hideInstalled) return null;

    const label = app.button || app.name;
    const ios = isIos();

    // Nothing to offer: no install prompt from the browser and no iPhone help.
    if (!event && !(ios && app.ios)) return null;

    const click = async () => {
        if (event) {
            try {
                await event.prompt();
                const choice = await event.userChoice;
                if (choice.outcome === 'accepted') toast.success(t('app.installing', { name: app.name }));
            } catch {
                // dismissed
            }
            (window as unknown as { __nxInstall?: InstallEvent | null }).__nxInstall = null;
            setEvent(null);
            return;
        }
        setHelp((v) => !v);
    };

    return (
        <div className={'nx-tb-app-wrap'}>
            <button type={'button'} className={'nx-tb-app'} onClick={() => void click()} title={label} aria-label={label}>
                {app.icon ? <img className={'nx-tb-app-icon'} src={app.icon} alt={''} width={18} height={18} /> : <Fa icon={'window-maximize'} />}
                <span>{label}</span>
            </button>
            {help && (
                <div className={'nx-tb-app-help'} role={'dialog'}>
                    <strong className={'nx-tb-app-help-title'}>
                        {app.icon && <img src={app.icon} alt={''} width={28} height={28} />}
                        {app.name}
                    </strong>
                    <p>
                        {t('app.iosTap')} <Fa icon={'arrow-up-from-bracket'} /> <b>{t('app.iosShare')}</b> {t('app.iosIn')} <b>{t('app.iosAdd')}</b>.
                    </p>
                    <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => setHelp(false)}>
                        {t('app.gotIt')}
                    </button>
                </div>
            )}
        </div>
    );
}
