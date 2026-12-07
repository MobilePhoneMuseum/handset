'use client';

import {type ReactTable, type RowData} from '@tanstack/react-table';
import {HugeiconsIcon} from '@hugeicons/react';
import {ArrowDownIcon, ArrowUpIcon} from '@hugeicons/core-free-icons';
import {Button} from '@/components/ui/button';
import {Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {type DataTableFeatures} from './data-table-features';

/** Sorting for the card view, which has no column headers; it sets the same sorting state as the headers. */
export function DataTableSort<TData extends RowData>({table}: { table: ReactTable<DataTableFeatures, TData> }) {
    const items = table.getAllLeafColumns()
        .filter((column) => column.getCanSort())
        .map((column) => ({value: column.id, label: column.columnDef.meta?.label ?? column.id}));
    if (items.length === 0) return null;

    const [current] = table.state.sorting;

    return (
        <div className="flex items-center gap-2">
            <Select
                items={items}
                value={current?.id ?? null}
                onValueChange={(id) => {
                    if (id) table.setSorting([{id, desc: current?.desc ?? false}]);
                }}
            >
                <SelectTrigger size="sm" aria-label="Sort by" className="min-w-32">
                    <SelectValue placeholder="Sort by"/>
                </SelectTrigger>
                <SelectContent>
                    <SelectGroup>
                        {items.map((item) => (
                            <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                        ))}
                    </SelectGroup>
                </SelectContent>
            </Select>
            <Button
                variant="outline"
                size="icon-sm"
                disabled={!current}
                aria-label={current?.desc ? 'Sorted descending; sort ascending' : 'Sorted ascending; sort descending'}
                onClick={() => current && table.setSorting([{id: current.id, desc: !current.desc}])}
            >
                <HugeiconsIcon icon={current?.desc ? ArrowDownIcon : ArrowUpIcon}/>
            </Button>
        </div>
    );
}
