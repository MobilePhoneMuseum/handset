'use client';

import React from 'react';
import {type Cell, type ReactTable, type Row, type RowData} from '@tanstack/react-table';
import {Checkbox} from '@/components/ui/checkbox';
import {Field, FieldLabel} from '@/components/ui/field';
import {Item, ItemActions, ItemContent, ItemGroup, ItemMedia, ItemSeparator, ItemTitle} from '@/components/ui/item';
import {Skeleton} from '@/components/ui/skeleton';
import {cn} from '@/lib/utils';
import {type DataTableCardSlot, type DataTableFeatures} from './data-table-features';
import {DataTableEmpty, type DataTableEmptyProps} from './data-table-empty';
import {DataTableSort} from './data-table-sort';

type TableCell<TData extends RowData> = Cell<DataTableFeatures, TData, unknown>;

// Facts with nothing to show are left out, rather than leaving a bare label.
const textSlots: DataTableCardSlot[] = ['subtitle', 'field', 'detail'];
const isEmpty = (value: unknown) => value === null || value === undefined || value === '';

/** A row's visible cells, grouped by the card slot their column's `meta.card` names. */
export function groupCellsBySlot<TData extends RowData>(row: Row<DataTableFeatures, TData>) {
    const slots: Partial<Record<DataTableCardSlot, TableCell<TData>[]>> = {};
    for (const cell of row.getVisibleCells()) {
        const slot = cell.column.columnDef.meta?.card;
        if (!slot || (textSlots.includes(slot) && isEmpty(cell.getValue()))) continue;
        (slots[slot] ??= []).push(cell);
    }
    return slots;
}

function DataTableCard<TData extends RowData>({table, row}: {
    table: ReactTable<DataTableFeatures, TData>;
    row: Row<DataTableFeatures, TData>;
}) {
    const slots = groupCellsBySlot(row);
    const render = (cell: TableCell<TData>) => <table.FlexRender key={cell.id} cell={cell}/>;
    const hasMeta = slots.badge || slots.subtitle || slots.field;

    return (
        // Cells keep the table's width caps; a row here has room to lift them.
        <Item
            role="listitem"
            variant={row.getIsSelected() ? 'muted' : 'default'}
            size="sm"
            data-state={row.getIsSelected() ? 'selected' : undefined}
            className="flex-nowrap [&_.truncate]:max-w-full"
        >
            {slots.select && <ItemMedia className="self-start pt-0.5">{slots.select.map(render)}</ItemMedia>}
            <ItemContent className="min-w-0">
                {slots.title && <ItemTitle className="w-full text-sm normal-case">{slots.title.map(render)}</ItemTitle>}
                {hasMeta && (
                    // One wrapping line of short facts, each labelled, rather than a label/value grid per row. Badges
                    // lead it, so the title keeps the row's full width.
                    <dl className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        {slots.badge?.map((cell) => (
                            <div key={cell.id} className="shrink-0">
                                <dt className="sr-only">{cell.column.columnDef.meta?.label ?? cell.column.id}</dt>
                                <dd>{render(cell)}</dd>
                            </div>
                        ))}
                        {slots.subtitle?.map((cell) => (
                            <div key={cell.id} className="min-w-0">
                                <dt className="sr-only">{cell.column.columnDef.meta?.label ?? cell.column.id}</dt>
                                <dd className="truncate">{render(cell)}</dd>
                            </div>
                        ))}
                        {slots.field?.map((cell) => (
                            <div key={cell.id} className="flex min-w-0 gap-1">
                                <dt className="shrink-0 text-muted-foreground">
                                    {cell.column.columnDef.meta?.label ?? cell.column.id}
                                </dt>
                                <dd className="min-w-0 truncate">{render(cell)}</dd>
                            </div>
                        ))}
                    </dl>
                )}
                {slots.detail?.map((cell) => (
                    // Long text gets its own line, as plain text so it can wrap where the table's cell truncates.
                    <p key={cell.id}
                       className="line-clamp-2 text-xs text-muted-foreground">{String(cell.getValue())}</p>
                ))}
            </ItemContent>
            {slots.actions && <ItemActions className="shrink-0 self-start">{slots.actions.map(render)}</ItemActions>}
        </Item>
    );
}

function DataTableCardSkeleton() {
    return (
        <Item size="sm" role="listitem" className="flex-nowrap">
            <ItemContent className="gap-2">
                <Skeleton className="h-4 w-48 rounded-none"/>
                <Skeleton className="h-3 w-full rounded-none"/>
            </ItemContent>
            <Skeleton className="size-8 shrink-0 rounded-none"/>
        </Item>
    );
}

/** Stands in for the header row's select-all checkbox, which the card view doesn't have. */
function DataTableSelectPage<TData extends RowData>({table}: { table: ReactTable<DataTableFeatures, TData> }) {
    const id = React.useId();
    return (
        <Field orientation="horizontal" className="w-auto">
            <Checkbox
                id={id}
                checked={table.getIsAllPageRowsSelected()}
                indeterminate={table.getIsSomePageRowsSelected()}
                onCheckedChange={(checked) => table.toggleAllPageRowsSelected(checked)}
            />
            <FieldLabel htmlFor={id}>Select page</FieldLabel>
        </Field>
    );
}

// One bordered list with dividers, like the table it replaces, rather than a stack of separate cards.
const groupClassName = 'gap-0 border has-data-[size=sm]:gap-0';

/**
 * DataTable's layout for narrow containers: each row as a compact Item, with its cells placed by their column's
 * `meta.card` slot: `title` is the main line; `badge`s, `subtitle` and `field`s share a line beneath, then each
 * `detail` gets a line of its own; `actions` sit at the row's end. Empty values are left out. Cells render exactly
 * as in the table, so links, badges and row menus are shared.
 */
export function DataTableCardList<TData extends RowData>({table, isLoading, skeletonCount, empty}: {
    table: ReactTable<DataTableFeatures, TData>;
    isLoading: boolean;
    skeletonCount: number;
    empty?: DataTableEmptyProps;
}) {
    const rows = table.getRowModel().rows;
    const canSelect = table.getVisibleLeafColumns().some((column) => column.columnDef.meta?.card === 'select');

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                {canSelect && rows.length > 0 ? <DataTableSelectPage table={table}/> : <span/>}
                <DataTableSort table={table}/>
            </div>
            {isLoading && rows.length === 0 ? (
                <ItemGroup aria-busy="true" aria-label="Loading" className={groupClassName}>
                    {Array.from({length: skeletonCount}).map((_, index) => (
                        <React.Fragment key={index}>
                            {index > 0 && <ItemSeparator className="my-0"/>}
                            <DataTableCardSkeleton/>
                        </React.Fragment>
                    ))}
                </ItemGroup>
            ) : rows.length ? (
                <ItemGroup className={cn(groupClassName, isLoading && 'opacity-50 transition-opacity')}>
                    {rows.map((row, index) => (
                        <React.Fragment key={row.id}>
                            {index > 0 && <ItemSeparator className="my-0"/>}
                            <DataTableCard table={table} row={row}/>
                        </React.Fragment>
                    ))}
                </ItemGroup>
            ) : (
                <DataTableEmpty {...empty}/>
            )}
        </div>
    );
}
