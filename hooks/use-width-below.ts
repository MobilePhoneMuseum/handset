import * as React from "react"
import {flushSync} from "react-dom"

/**
 * Whether the element behind the returned ref is narrower than each of `widths` (in px), in the same order. Measures
 * the element rather than the window, as the sidebar takes a varying share of it. Every flag is false until the first
 * measurement, so the client's first render matches the server's; it only renders again when a flag changes.
 */
export function useWidthBelow<T extends HTMLElement = HTMLDivElement>(widths: readonly number[]) {
    const ref = React.useRef<T>(null)
    const [below, setBelow] = React.useState<boolean[]>(() => widths.map(() => false))
    const key = widths.join(",")

    React.useEffect(() => {
        const element = ref.current
        const thresholds = key ? key.split(",").map(Number) : []
        if (!element || thresholds.length === 0 || typeof ResizeObserver === "undefined") return

        let current = ""
        const observer = new ResizeObserver(([entry]) => {
            const next = thresholds.map((width) => entry.contentRect.width < width)
            const nextKey = next.join(",")
            if (nextKey === current) return
            current = nextKey
            // Resize notifications arrive between layout and paint, so flushing stops the old layout showing for a frame.
            flushSync(() => setBelow(next))
        })
        observer.observe(element)
        return () => observer.disconnect()
    }, [key])

    return {ref, below}
}
