'use client';

import {useEffect} from 'react';
import {useRouter} from 'next/navigation';

/** The element a "/" press focuses, e.g. a list's search box. */
export const SEARCH_SHORTCUT_ATTRIBUTE = 'data-search-shortcut';

// How long after "g" the second key of a "go to" sequence counts.
const SEQUENCE_TIMEOUT_MS = 1000;

const goTo: Record<string, string> = {s: '/quick-scan'};

/** True while focus is somewhere keys type into, where shortcuts must not fire. */
export function isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    if (target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return true;
    // Open menus, listboxes and dialogs handle their own keys.
    return Boolean(target.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'));
}

/**
 * Site-wide shortcuts, outside text fields: "/" focuses the page's search box, and "g" then "s" opens Quick Scan.
 * Keys with modifiers are left alone, so browser and screen reader shortcuts are unaffected.
 */
export function KeyboardShortcuts() {
    const router = useRouter();

    useEffect(() => {
        let pendingGo: number | null = null;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) {
                return;
            }

            if (pendingGo !== null) {
                const href = goTo[event.key.toLowerCase()];
                window.clearTimeout(pendingGo);
                pendingGo = null;
                if (href) {
                    event.preventDefault();
                    router.push(href);
                }
                return;
            }

            if (event.key === '/') {
                const search = document.querySelector<HTMLElement>(`[${SEARCH_SHORTCUT_ATTRIBUTE}]`);
                if (!search) return;
                event.preventDefault();
                search.focus();
                return;
            }

            if (event.key === 'g') pendingGo = window.setTimeout(() => (pendingGo = null), SEQUENCE_TIMEOUT_MS);
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            if (pendingGo !== null) window.clearTimeout(pendingGo);
        };
    }, [router]);

    return null;
}
