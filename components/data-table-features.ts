import {
    columnFilteringFeature,
    columnVisibilityFeature,
    createFilteredRowModel,
    createPaginatedRowModel,
    createSortedRowModel,
    filterFn_includesString,
    rowPaginationFeature,
    rowSelectionFeature,
    rowSortingFeature,
    sortFn_alphanumeric,
    sortFn_text,
    tableFeatures,
} from "@tanstack/react-table"

// Tailwind's container sizes, so column breakpoints read like the `@container` classes used elsewhere.
export const containerSizes = {
    "@sm": 384,
    "@md": 448,
    "@lg": 512,
    "@xl": 576,
    "@2xl": 672,
    "@3xl": 768,
    "@4xl": 896,
    "@5xl": 1024,
    "@6xl": 1152,
    "@7xl": 1280,
} as const

export type ContainerSize = keyof typeof containerSizes

/**
 * Where a column's cell renders in the card view (see DataTableCardList): `title` is the row's main line; `badge`s,
 * `subtitle` (an identifier) and `field`s share the line beneath; a `detail` is long text, shown as plain text on a
 * line of its own. Columns without one are left out.
 */
export type DataTableCardSlot = "select" | "title" | "subtitle" | "field" | "detail" | "badge" | "actions"

export interface DataTableColumnMeta {
    /**
     * Lets the table hide the column when it's too narrow for every column (see useDataTableFit); the lowest
     * priority goes first. Columns without one always show. Choices made in the View menu or a header's Hide
     * option win over it, and the card view, which has room for every field, ignores it.
     */
    hidePriority?: number
    /** Plain-text name, for card field labels, the View menu and the card view's sort control. */
    label?: string
    card?: DataTableCardSlot
}

// New in v9: declare the features this table uses — anything you don't
// register is tree-shaken out of the bundle.
export const features = tableFeatures({
    columnFilteringFeature,
    columnVisibilityFeature,
    rowPaginationFeature,
    rowSelectionFeature,
    rowSortingFeature,
    filteredRowModel: createFilteredRowModel(),
    paginatedRowModel: createPaginatedRowModel(),
    sortedRowModel: createSortedRowModel(),
    filterFns: {includesString: filterFn_includesString},
    sortFns: {alphanumeric: sortFn_alphanumeric, text: sortFn_text},
    columnMeta: {} as DataTableColumnMeta,
})

// Pass this as the first generic argument to `ColumnDef`, `Column`, `Table`,
// and `Row` so each type knows which feature APIs are available.
export type DataTableFeatures = typeof features