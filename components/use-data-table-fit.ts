'use client';

import React from 'react';
import {flushSync} from 'react-dom';

type Fit = {
    /** Columns hidden to make the table fit, in the order they went, with the width the table needed before each. */
    hidden: { id: string; width: number }[];
    /** Set once hiding every candidate still left the table too wide; the width it needed then. */
    cards: { width: number } | null;
};

const fitsEverything: Fit = {hidden: [], cards: null};

/**
 * Fits DataTable to the element behind `containerRef` by measuring rather than guessing column widths, which depend on
 * the data. While the table overflows, the next of `candidates` (column ids, first to hide first) is hidden; once
 * there is nothing left to hide, `cards` is set. Each step undoes once the container is as wide as the table needed
 * before it. It all happens in layout effects, so no step is painted. Starts again when any of `resetKeys` changes,
 * e.g. with new rows, as they may need different widths.
 *
 * Without layout (e.g. jsdom) nothing is measured, so every column shows.
 */
export function useDataTableFit(
    containerRef: React.RefObject<HTMLElement | null>,
    candidates: string[],
    canUseCards: boolean,
    resetKeys: readonly unknown[]
) {
    const [fit, setFit] = React.useState<Fit>(fitsEverything);
    const [fitFor, setFitFor] = React.useState(resetKeys);
    if (resetKeys.length !== fitFor.length || resetKeys.some((key, index) => key !== fitFor[index])) {
        setFitFor(resetKeys);
        setFit(fitsEverything);
    }

    // Renders again on resize, so the layout effect below measures the new width.
    const [resizeCount, setResizeCount] = React.useState(0);
    React.useEffect(() => {
        const element = containerRef.current;
        if (!element || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(() => flushSync(() => setResizeCount((count) => count + 1)));
        observer.observe(element);
        return () => observer.disconnect();
    }, [containerRef]);

    React.useLayoutEffect(() => {
        const container = containerRef.current;
        const width = container?.clientWidth;
        if (!container || !width) return;

        if (fit.cards) {
            if (width >= fit.cards.width) setFit((current) => ({...current, cards: null}));
            return;
        }

        const scroller = container.querySelector<HTMLElement>('[data-slot=table-container]');
        if (!scroller) return;
        // The width the container would need for the table as it is now.
        const needed = scroller.scrollWidth + (width - scroller.clientWidth);

        if (needed > width) {
            const next = candidates.find((id) => !fit.hidden.some((column) => column.id === id));
            if (next) setFit((current) => ({...current, hidden: [...current.hidden, {id: next, width: needed}]}));
            else if (canUseCards) setFit((current) => ({...current, cards: {width: needed}}));
            return;
        }

        const last = fit.hidden.at(-1);
        if (last && width >= last.width) setFit((current) => ({...current, hidden: current.hidden.slice(0, -1)}));
    }, [containerRef, fit, candidates, canUseCards, resizeCount, fitFor]);

    return {
        hiddenIds: React.useMemo(() => fit.hidden.map((column) => column.id), [fit.hidden]),
        cards: fit.cards !== null,
        reset: () => setFit(fitsEverything),
    };
}
