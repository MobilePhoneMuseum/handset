'use client';

import React from 'react';
import type {ReactTable, RowData} from '@tanstack/react-table';
import type {DataTableFeatures} from './data-table-features';

/**
 * Clears a server-paginated table's selection whenever `resetKey` changes. Batch actions only see rows on the
 * current page, so key it on whatever changes the visible set: page, page size, search, filter and sort.
 */
export function DataTableSelectionReset<TData extends RowData>({table, resetKey}: {
    table: ReactTable<DataTableFeatures, TData>;
    resetKey: string;
}) {
    // The table instance changes identity every render, so only the key should trigger a reset.
    const resetSelection = React.useEffectEvent(() => {
        table.resetRowSelection();
    });

    React.useEffect(() => {
        resetSelection();
    }, [resetKey]);
    return null;
}
