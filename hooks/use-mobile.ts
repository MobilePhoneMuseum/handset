import * as React from "react"

const MOBILE_BREAKPOINT = 768
// Tailwind's lg; between md and lg the sidebar collapses to icons so tables keep their width.
const TABLET_BREAKPOINT = 1024

// False on the server and during hydration, then follows the media query.
function useMediaQuery(query: string) {
    const subscribe = React.useCallback((onChange: () => void) => {
        const mql = window.matchMedia(query)
        mql.addEventListener("change", onChange)
        return () => mql.removeEventListener("change", onChange)
    }, [query])

    return React.useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false)
}

export function useIsMobile() {
    return useMediaQuery(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
}

export function useIsTablet() {
    return useMediaQuery(`(min-width: ${MOBILE_BREAKPOINT}px) and (max-width: ${TABLET_BREAKPOINT - 1}px)`)
}
