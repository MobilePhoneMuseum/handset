'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import {useRouter} from 'next/navigation';

// Marks the extra history entry that catches Back. Next copies its own state into it, so it restores the same page.
const LOCK_STATE_KEY = '__navigationLock';

type LeaveTarget = { kind: 'link'; href: string } | { kind: 'back' };

export type NavigationLock = {
    /** A leave attempt is waiting for the user to confirm or cancel it. */
    leavePending: boolean;
    /** Asks before leaving for `href`, as if a link to it was clicked. */
    requestLeave: (href: string) => void;
    stay: () => void;
    /** Confirms the pending leave attempt. */
    leave: () => void;
    /** Unlocks and goes to `href` without asking. */
    release: (href: string) => void;
};

/** Returns the in-app destination of a plain left click on a link, or null if it would not leave the page here. */
export function getLockedLinkHref(event: MouseEvent, currentHref: string): string | null {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return null;
    }
    const target = event.target as Element | null;
    const anchor = typeof target?.closest === 'function' ? target.closest('a[href]') as HTMLAnchorElement | null : null;
    if (!anchor || (anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download')) return null;

    const current = new URL(currentHref);
    const url = new URL(anchor.href, current);
    // Other sites are covered by beforeunload; links within this page do not leave it.
    if (url.origin !== current.origin) return null;
    if (url.pathname === current.pathname && url.search === current.search) return null;
    return url.pathname + url.search + url.hash;
}

/**
 * Stops the user leaving the page while `active`: in-app links and Back ask first, and reloading or closing the tab
 * shows the browser's own prompt. `fallbackHref` is where a confirmed Back goes when there is no earlier page.
 *
 * Catching Back adds a history entry, which stays behind if the lock is lifted without leaving (e.g. a form is saved).
 * Pages that lock and unlock in place pass `guardBack: false`, so only links, reloads and closing the tab ask.
 */
export function useNavigationLock(
    active: boolean,
    fallbackHref: string,
    {guardBack = true}: { guardBack?: boolean } = {},
): NavigationLock {
    const router = useRouter();
    const [leaveTarget, setLeaveTarget] = useState<LeaveTarget | null>(null);
    const unlock = useRef<() => void>(() => undefined);

    useEffect(() => {
        if (!active) return;

        const handleClick = (event: MouseEvent) => {
            const href = getLockedLinkHref(event, window.location.href);
            if (!href) return;
            // Capturing on window runs before Next's Link handler, so stopping here cancels the navigation.
            event.preventDefault();
            event.stopPropagation();
            setLeaveTarget({kind: 'link', href});
        };
        const handlePopState = () => {
            // Forward onto the lock entry needs no action; anything else is Back off it, so put it back and ask.
            if (window.history.state?.[LOCK_STATE_KEY]) return;
            window.history.pushState({[LOCK_STATE_KEY]: true}, '');
            setLeaveTarget({kind: 'back'});
        };
        const handleBeforeUnload = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = '';
        };

        // Strict Mode runs this twice, so only add the lock entry once.
        if (guardBack && !window.history.state?.[LOCK_STATE_KEY]) window.history.pushState({[LOCK_STATE_KEY]: true}, '');
        window.addEventListener('click', handleClick, true);
        if (guardBack) window.addEventListener('popstate', handlePopState);
        window.addEventListener('beforeunload', handleBeforeUnload);

        let locked = true;
        unlock.current = () => {
            if (!locked) return;
            locked = false;
            window.removeEventListener('click', handleClick, true);
            window.removeEventListener('popstate', handlePopState);
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
        return () => unlock.current();
    }, [active, guardBack]);

    const release = useCallback((href: string) => {
        unlock.current();
        // Replace, so the lock entry does not stay behind in history; without one, leave as a link would.
        if (guardBack) router.replace(href);
        else router.push(href);
    }, [guardBack, router]);

    const leave = useCallback(() => {
        const target = leaveTarget;
        setLeaveTarget(null);
        if (!target) return;
        if (target.kind === 'link') {
            release(target.href);
            return;
        }
        unlock.current();
        // Step back over the lock entry and this page; with nothing before them, fall back instead.
        if (window.history.length > 2) window.history.go(-2);
        else router.replace(fallbackHref);
    }, [fallbackHref, leaveTarget, release, router]);

    return {
        leavePending: leaveTarget !== null,
        requestLeave: useCallback((href: string) => setLeaveTarget({kind: 'link', href}), []),
        stay: useCallback(() => setLeaveTarget(null), []),
        leave,
        release,
    };
}
