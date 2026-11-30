/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:b2ff340387
 */
// Nexora theme: the panel's full-page screens (404, server error, access denied, installing...)
// in the theme's own style (Theme Editor → Error Pages). Same exports and props as the panel's
// ScreenBlock, so every page that uses it keeps working.
import PageContentBlock from '@/components/elements/PageContentBlock';
import ErrorScreen from '@/nexora/ErrorScreen';
import type { ErrorKind } from '@/nexora/ErrorScreen';
import NotFoundSvg from '@/assets/images/not_found.svg';
import ServerErrorSvg from '@/assets/images/server_error.svg';
import ServerInstallSvg from '@/assets/images/server_installing.svg';
import ServerRestoreSvg from '@/assets/images/server_restore.svg';

/** The panel's illustrations for a `ScreenBlock`. */
export const screenImages = {
    error: ServerErrorSvg,
    installing: ServerInstallSvg,
    notFound: NotFoundSvg,
    restoring: ServerRestoreSvg,
} as const;

interface BaseProps {
    title: string;
    image: string;
    message: string;
    className?: string;
    onRetry?: () => void;
    onBack?: () => void;
}

interface PropsWithRetry extends BaseProps {
    onRetry?: () => void;
    onBack?: never;
}

interface PropsWithBack extends BaseProps {
    onBack?: () => void;
    onRetry?: never;
}

export type ScreenBlockProps = PropsWithBack | PropsWithRetry;

function kindOf(image: string, title: string): ErrorKind {
    if (image === NotFoundSvg) return 'notfound';
    if (image === ServerInstallSvg || image === ServerRestoreSvg) return 'busy';
    if (/denied|forbidden|permission/i.test(title)) return 'denied';
    return 'error';
}

const ScreenBlock = ({ title, image, message, onBack, onRetry, className }: ScreenBlockProps) => (
    <PageContentBlock>
        <ErrorScreen kind={kindOf(image, title)} title={title} message={message} image={image} onBack={onBack} onRetry={onRetry} className={className} />
    </PageContentBlock>
);

type ServerErrorProps = (Omit<PropsWithBack, 'image' | 'title'> | Omit<PropsWithRetry, 'image' | 'title'>) & {
    title?: string;
};

const ServerError = ({ title = 'Something went wrong', message, onBack, onRetry, className }: ServerErrorProps) =>
    onRetry ? (
        <ScreenBlock title={title} image={ServerErrorSvg} message={message} onRetry={onRetry} className={className} />
    ) : (
        <ScreenBlock title={title} image={ServerErrorSvg} message={message} onBack={onBack} className={className} />
    );

const AccessDenied = ({ message }: Pick<BaseProps, 'message'>) => <ScreenBlock title={'Access Denied'} image={ServerErrorSvg} message={message} />;

const NotFound = ({ title, message, onBack }: Partial<Pick<ScreenBlockProps, 'title' | 'message' | 'onBack'>>) => (
    <ScreenBlock title={title || '404'} image={NotFoundSvg} message={message || 'The requested resource was not found.'} onBack={onBack} />
);

export { AccessDenied, ServerError, NotFound };
export default ScreenBlock;
