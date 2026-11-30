/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:8bec94916e
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

/**
 * Copies text to the clipboard. navigator.clipboard only exists on HTTPS (or localhost),
 * so on a panel opened over plain http:// the old execCommand('copy') way is used.
 */
export async function copyText(text: string): Promise<void> {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
        try {
            await navigator.clipboard.writeText(text);
            return;
        } catch {
            // fall through to the fallback (e.g. permission denied)
        }
    }

    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.left = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    const selection = document.getSelection();
    const previous = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
    area.select();
    area.setSelectionRange(0, text.length);
    let ok = false;
    try {
        ok = document.execCommand('copy');
    } finally {
        area.remove();
        if (previous && selection) {
            selection.removeAllRanges();
            selection.addRange(previous);
        }
    }
    if (!ok) throw new Error('copy failed');
}

/** copy(key, text) copies and marks `key` as copied for 1.5 s (for a check icon). */
export function useCopy() {
    const [copied, setCopied] = useState<string | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    useEffect(() => () => clearTimeout(timer.current), []);

    const copy = useCallback((key: string, text: string) => {
        if (!text) return;
        copyText(text).then(
            () => {
                setCopied(key);
                clearTimeout(timer.current);
                timer.current = setTimeout(() => setCopied(null), 1500);
            },
            () => toast.error('Could not copy. Select the text and press Ctrl+C.')
        );
    }, []);

    return { copied, copy };
}
