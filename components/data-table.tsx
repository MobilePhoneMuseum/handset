'use client';

import React from 'react';
import {
    type ColumnDef,
    type ColumnVisibilityState,
    functionalUpdate,
    type OnChangeFn,
    type PaginationState,
    type ReactTable,
    type RowData,
    type SortingState,
    type TableState,
    useTable,
} from '@tanstack/react-table';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow,} from '@/components/ui/table';
import {Skeleton} from '@/components/ui/skeleton';
import {type ContainerSize, containerSizes, type DataTableFeatures, features} from './data-table-features';
import {DataTableCardList} from './data-table-card-list';
import {DataTableEmpty, type DataTableEmptyProps} from './data-table-empty';
import {useWidthBelow} from '@/hooks/use-width-below';
import {useDataTableFit} from './use-data-table-fit';
import {DataTablePagination} from './data-table-pagination';

function getColumnId<TData extends RowData>(column: ColumnDef<DataTableFeatures, TData>) {
    if (column.id) return column.id;
    return 'accessorKey' in column && column.accessorKey ? String(column.accessorKey) : undefined;
}

interface DataTableProps<TData extends RowData> {
    columns: ColumnDef<DataTableFeatures, TData>[];
    data: TData[];
    getRowId?: (row: TData) => string;
    toolbar?: (table: ReactTable<DataTableFeatures, TData>) => React.ReactNode;
    renderBatchActions?: (
        selectedRows: TData[],
        clearSelection: () => void
    ) => React.ReactNode;
    pagination?: PaginationState;
    onPaginationChange?: OnChangeFn<PaginationState>;
    rowCount?: number;
    manualPagination?: boolean;
    sorting?: SortingState;
    onSortingChange?: OnChangeFn<SortingState>;
    manualSorting?: boolean;
    isLoading?: boolean;
    /**
     * Below this container size, rows always show as cards (see DataTableCardList) rather than table rows; above it,
     * only when the table can't fit by hiding columns. `false` keeps the table. Needs a column with a `meta.card` slot.
     */
    cardsBelow?: ContainerSize | false;
    /** What to say when there are no rows; the default suggests changing the search or filter. */
    empty?: DataTableEmptyProps;
}

export function DataTable<TData extends RowData>({
                                                     columns,
                                                     data = [],
                                                     getRowId,
                                                     toolbar,
                                                     renderBatchActions,
                                                     pagination,
                                                     onPaginationChange,
                                                     rowCount,
                                                     manualPagination,
                                                     sorting,
                                                     onSortingChange,
                                                     manualSorting,
                                                     isLoading = false,
                                                     cardsBelow = '@3xl',
                                                     empty,
                                                 }: DataTableProps<TData>) {
    const state: Partial<TableState<DataTableFeatures>> = {};
    if (pagination) {
        state.pagination = pagination;
    }
    if (sorting) {
        state.sorting = sorting;
    }

    const hasCards = cardsBelow !== false && columns.some((column) => column.meta?.card);
    const {ref: containerRef, below: [narrow]} = useWidthBelow(hasCards ? [containerSizes[cardsBelow]] : []);
    // Only columns the user has shown or hidden themselves; the rest are the table's to hide when space is short.
    const [userVisibility, setUserVisibility] = React.useState<ColumnVisibilityState>({});
    const candidates = React.useMemo(() => columns
        .flatMap((column) => {
            const id = getColumnId(column);
            const priority = column.meta?.hidePriority;
            return id && priority !== undefined && !(id in userVisibility) ? [{id, priority}] : [];
        })
        .sort((a, b) => a.priority - b.priority)
        .map(({id}) => id), [columns, userVisibility]);
    const fit = useDataTableFit(containerRef, candidates, hasCards, [data, pagination?.pageIndex]);
    const showCards = hasCards && (narrow || fit.cards);
    // Cards have room for every field, so columns only hide for width in the table.
    const columnVisibility = React.useMemo<ColumnVisibilityState>(() => ({
        ...(showCards ? {} : Object.fromEntries(fit.hiddenIds.map((id) => [id, false]))),
        ...userVisibility,
    }), [showCards, fit.hiddenIds, userVisibility]);
    state.columnVisibility = columnVisibility;

    const handleColumnVisibilityChange: OnChangeFn<ColumnVisibilityState> = (updater) => {
        const next = functionalUpdate(updater, columnVisibility);
        const ids = new Set([...Object.keys(columnVisibility), ...Object.keys(next)]);
        const changed: ColumnVisibilityState = {};
        ids.forEach((id) => {
            const visible = next[id] ?? true;
            if (visible !== (columnVisibility[id] ?? true)) changed[id] = visible;
        });
        setUserVisibility((prev) => ({...prev, ...changed}));
        fit.reset();
    };

    const table = useTable({
        features,
        data,
        columns,
        getRowId,
        manualPagination,
        onPaginationChange,
        rowCount,
        manualSorting,
        onSortingChange,
        onColumnVisibilityChange: handleColumnVisibilityChange,
        state,
    });

    const selectedRows = table.getSelectedRowModel().rows.map((row) => row.original);
    const hasSelection = selectedRows.length > 0;

    const clearSelection = () => {
        table.resetRowSelection();
    };

    const skeletonRowCount = pagination?.pageSize || 10;
    const visibleColumnCount = table.getVisibleLeafColumns().length;

    return (
        <div ref={containerRef} className="space-y-4">
            {toolbar && toolbar(table)}

            {hasSelection && renderBatchActions && (
                <div
                    className="flex flex-col gap-2 rounded-none border border-primary/20 bg-primary/5 px-4 py-2 text-sm transition-all animate-in fade-in-50 sm:flex-row sm:items-center sm:justify-between">
                    <div className="font-medium text-foreground">
                        {selectedRows.length} item{selectedRows.length > 1 ? 's' : ''} selected
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {renderBatchActions(selectedRows, clearSelection)}
                    </div>
                </div>
            )}

            {showCards ? (
                <DataTableCardList table={table} isLoading={isLoading} skeletonCount={Math.min(skeletonRowCount, 10)}
                                   empty={empty}/>
            ) : (
                <div className="relative overflow-hidden rounded-none border">
                    <Table className={isLoading && (data?.length ?? 0) > 0 ? 'opacity-50 transition-opacity' : ''}>
                        <TableHeader>
                            {table.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => {
                                        return (
                                            <TableHead key={header.id}>
                                                {header.isPlaceholder ? null : (
                                                    <table.FlexRender header={header}/>
                                                )}
                                            </TableHead>
                                        );
                                    })}
                                </TableRow>
                            ))}
                        </TableHeader>
                        <TableBody>
                            {isLoading && (!data || data.length === 0) ? (
                                Array.from({length: Math.min(skeletonRowCount, 10)}).map((_, rowIndex) => (
                                    <TableRow key={`skeleton-${rowIndex}`}>
                                        {Array.from({length: visibleColumnCount}).map((_, colIndex) => (
                                            <TableCell key={`skeleton-cell-${colIndex}`} className="py-3">
                                                <Skeleton className="h-5 w-full rounded-none"/>
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                ))
                            ) : table.getRowModel().rows?.length ? (
                                table.getRowModel().rows.map((row) => (
                                    <TableRow
                                        key={row.id}
                                        data-state={row.getIsSelected() && 'selected'}
                                    >
                                        {row.getVisibleCells().map((cell) => (
                                            <TableCell key={cell.id}>
                                                <table.FlexRender cell={cell}/>
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={visibleColumnCount} className="p-0">
                                        <DataTableEmpty {...empty}/>
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
            )}

            <DataTablePagination table={table}/>
        </div>
    );
}
