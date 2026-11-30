/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:315dbdb18a
 */
import { useState, type CSSProperties } from 'react';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';

/** Built-in look of the server software of an egg (see app/Nexora/EggKinds.php). */
export interface EggKind {
    id: string;
    label: string;
    icon: string;
    brand: boolean;
    from: string;
    to: string;
    /** Real logo of the software (MCJars icon set) or of the game (Steam library logo), empty when there is none. */
    official?: string;
    /** The official logo is a wide game title logo (Steam): drawn on the game's colours. */
    officialWide?: boolean;
}

interface Looked {
    image?: string;
    logo?: string;
    kind?: EggKind;
}

export function kindVars(kind?: EggKind): CSSProperties | undefined {
    if (!kind) return undefined;
    return { '--k-from': kind.from, '--k-to': kind.to } as CSSProperties;
}

/**
 * The logo square: the uploaded logo of the egg, else the built-in tile of its software,
 * else (logos turned off / older backend) a plain icon.
 */
export function EggLogo({ server, fallback = 'server' }: { server?: Looked | null; fallback?: string }) {
    const on = getNexoraConfig().layout.cardLogos !== false;
    if (server?.logo && on) return <img src={server.logo} alt={''} draggable={false} />;
    if (server?.kind && on) {
        if (server.kind.official && getNexoraConfig().layout.cardOfficial !== false) {
            return <OfficialLogo kind={server.kind} />;
        }
        return <KindTile kind={server.kind} />;
    }
    // No logo: the old behaviour (egg background as the icon) keeps working.
    if (server?.image) return <img src={server.image} alt={''} draggable={false} />;
    return <Fa icon={fallback} />;
}

function KindTile({ kind }: { kind: EggKind }) {
    return (
        <span className={'nx-kind-logo'} style={kindVars(kind)} title={kind.label} data-kind={kind.id}>
            <Fa icon={kind.icon} brand={kind.brand} />
        </span>
    );
}

/** The real software logo; falls back to the coloured tile when the image cannot load. */
function OfficialLogo({ kind }: { kind: EggKind }) {
    const [failed, setFailed] = useState(false);
    if (failed) return <KindTile kind={kind} />;
    return (
        <span className={'nx-kind-logo nx-kind-official' + (kind.officialWide ? ' is-wide' : '')} style={kind.officialWide ? kindVars(kind) : undefined} title={kind.label} data-kind={kind.id}>
            <img src={kind.official} alt={kind.label} draggable={false} loading={'lazy'} onError={() => setFailed(true)} />
        </span>
    );
}

/** Built-in background of a kind: gradient, dot pattern and a big faded glyph. */
export function EggArt({ kind, className }: { kind?: EggKind; className?: string }) {
    if (!kind) return null;
    return (
        <span className={'nx-kind-art' + (className ? ` ${className}` : '')} style={kindVars(kind)} data-kind={kind.id} aria-hidden>
            {kind.official && getNexoraConfig().layout.cardOfficial !== false ? (
                <img src={kind.official} alt={''} className={'nx-kind-glyph nx-kind-glyph-img'} draggable={false} loading={'lazy'}
                     onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
            ) : (
                <Fa icon={kind.icon} brand={kind.brand} className={'nx-kind-glyph'} />
            )}
        </span>
    );
}

/** Whether a server gets the built-in background (no uploaded one, built-in backgrounds on). */
export function hasArt(server?: Looked | null): boolean {
    const layout = getNexoraConfig().layout;
    return !!server?.kind && !server.image && layout.cardArt !== false;
}
