/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ab0b6a17c2
 */
/*
 * Nexora theme: Avatar.User shows the profile picture uploaded on the account page,
 * or the user's initials. Self-contained on purpose (no @/nexora imports).
 *
 * Pterodactyl 2.0 beta version: the panel's Avatar of that version (skins, `replaceable`, the exported
 * prop types) with the Nexora user avatar. Without the Nexora config the panel's generated avatar is shown.
 */
import { useEffect, useState } from 'react';
import BoringAvatar from 'boring-avatars';
import { useCurrentUser } from '@/api/account/queries';
import { replaceable, useSkin } from '@/themes/skins';

const palette = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)'];

export type AvatarVariant = 'beam' | 'marble' | 'pixel' | 'sunset' | 'ring' | 'bauhaus';

export interface AvatarProps {
    /** Seeds the generated pattern; the panel uses a user's UUID. */
    name: string;
    size?: number | string;
    variant?: AvatarVariant;
    square?: boolean;
    title?: boolean;
    className?: string;
    /** An uploaded picture drawn in place of the pattern, such as a user's `avatar` (panels from 2.0 beta.2). */
    image?: string | null;
}

interface Me {
    avatar?: string;
    first?: string;
    last?: string;
    username?: string;
}

const readMe = (): Me | null => (window as unknown as { NexoraConfig?: { me?: Me | null } }).NexoraConfig?.me ?? null;

export function initialsOf(first?: string, last?: string, username?: string): string {
    const a = (first || '').trim();
    const b = (last || '').trim();
    if (a || b) return ((a[0] || '') + (b[0] || '')).toUpperCase() || (a || b).slice(0, 2).toUpperCase();
    return (username || '?').slice(0, 2).toUpperCase();
}

export function useMe(): Me | null {
    const [me, setMe] = useState<Me | null>(readMe);
    useEffect(() => {
        const on = () => setMe({ ...(readMe() ?? {}) });
        window.addEventListener('nexora:me', on);
        return () => window.removeEventListener('nexora:me', on);
    }, []);
    return me;
}

function CoreAvatar({ variant = 'beam', image, className, ...props }: AvatarProps) {
    const ui = useSkin('Avatar', { variant });

    if (image) {
        // Shaped and sized like the pattern: round unless `square`, and as wide as its box without a `size`.
        return (
            <img
                src={image}
                alt={props.title ? props.name : ''}
                style={{ width: props.size ?? '100%', height: props.size, aspectRatio: '1', objectFit: 'cover', borderRadius: props.square ? undefined : '50%' }}
                {...ui('root', className)}
            />
        );
    }

    return <BoringAvatar colors={palette} variant={variant} {...props} {...ui('root', className)} />;
}

const _Avatar = replaceable('Avatar', CoreAvatar);

const UserAvatar = ({ variant = 'beam', size = 40, className, ...props }: Omit<AvatarProps, 'name'>) => {
    const user = useCurrentUser();
    const me = useMe();
    const px = typeof size === 'number' ? `${size}px` : String(size);

    // The panel's own uploaded picture (newer panels) when Nexora has none.
    const panelImage = (user as { avatar?: string | null }).avatar ?? null;
    if (!me) {
        return <_Avatar name={user.uuid} image={panelImage} variant={variant} size={size} className={className} {...props} />;
    }

    if (me.avatar || panelImage) {
        return (
            <img
                src={me.avatar || panelImage || ''}
                alt={''}
                className={'nx-avatar' + (className ? ` ${className}` : '')}
                style={{ width: px, height: px, borderRadius: '50%', objectFit: 'cover', flex: 'none' }}
            />
        );
    }

    return (
        <span
            className={'nx-avatar nx-avatar-initials' + (className ? ` ${className}` : '')}
            aria-hidden
            style={{
                width: px,
                height: px,
                borderRadius: '50%',
                flex: 'none',
                display: 'inline-grid',
                placeItems: 'center',
                fontWeight: 700,
                fontSize: `calc(${px} * 0.4)`,
                letterSpacing: '.02em',
                color: '#fff',
                background: 'linear-gradient(135deg, var(--primary), color-mix(in oklab, var(--primary) 45%, #0b0d14))',
            }}
        >
            {initialsOf(me.first, me.last, me.username || user.username)}
        </span>
    );
};

UserAvatar.displayName = 'Avatar.User';

const Avatar = Object.assign(_Avatar, {
    User: UserAvatar,
});

export default Avatar;
