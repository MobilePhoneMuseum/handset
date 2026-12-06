'use client';

import React from 'react';
import Link from 'next/link';
import {DataTable} from '@/components/data-table';
import {DataTableToolbar} from '@/components/data-table-toolbar';
import {useQuery} from '@apollo/client/react';
import PageHeadbar from '@/components/page-headbar';
import {Button} from '@/components/ui/button';
import {HugeiconsIcon} from '@hugeicons/react';
import {FlipPhoneIcon, Loading03Icon, Location08Icon, PrinterIcon, WandSparkles,} from '@hugeicons/core-free-icons';
import {gql} from '@/types/gql';
import {usePrinter} from '@/hooks/use-printer';
import {toast} from '@/components/ui/toast';
import type {Notify} from '@/lib/notify';
import {batchPrintLabels} from '@/lib/printer/batch-print-labels';
import {columns, type Product} from '@/app/products/columns';
import {productLabelTemplate} from '@/lib/printer/label-templates';
import {ChangeProductLocationDialog} from '@/components/products/change-product-location-dialog';
import {buildProductFilter} from '@/app/products/product-filter';
import {shortUrlHost} from '@/lib/location-slug';
import {DataTableSelectionReset} from '@/components/data-table-selection-reset';
import {QueryError} from '@/components/query-error';
import {useListUrlState} from '@/hooks/use-list-url-state';
import type {ListStateDefaults} from '@/lib/list-url-state';
import {toSortFields} from '@/lib/sort-fields';

const notify: Notify = (notification) => toast.add(notification);

const GET_PRODUCTS = gql(`
    query QueryProducts(
        $limit: Int
        $page: Int
        $filter: product_filter
        $sort: [String]
    ) {
        product(
            limit: $limit
            page: $page
            filter: $filter
            sort: $sort
        ) {
            id
            status
            imei
            description
            location {
                id
                slug
                name
                type
            }
            model_id {
                id
                name
                display_name
                brand_id {
                    id
                    name
                }
                slug
            }
        }
        product_aggregated(filter: $filter) {
            count {
                id
            }
        }
    }
`);

const getProductRowId = (product: Product) => product.id;

const listDefaults: ListStateDefaults = {filterParam: 'status', filter: 'all', pageSize: 20, sorting: []};

export default function Page() {
    const {
        search,
        searchInput,
        setSearchInput,
        filter: statusFilter,
        setFilter: setStatusFilter,
        pagination,
        onPaginationChange,
        sorting,
        onSortingChange,
        reset,
    } = useListUrlState(listDefaults);
    const [locationBatch, setLocationBatch] = React.useState<{
        productIds: string[];
        clearSelection: () => void;
    } | null>(null);

    const printer = usePrinter();
    const {isPrinting} = printer;

    const sortVariables = React.useMemo(
        () => (sorting.length === 0 ? undefined : toSortFields(sorting)),
        [sorting],
    );

    const filterVariables = React.useMemo(
        () => buildProductFilter(search, statusFilter, shortUrlHost),
        [search, statusFilter]
    );

    const {data, loading, error, refetch} = useQuery(GET_PRODUCTS, {
        variables: {
            limit: pagination.pageSize,
            page: pagination.pageIndex + 1,
            filter: filterVariables,
            sort: sortVariables,
        },
        notifyOnNetworkStatusChange: true,
    });

    // Batch actions only see rows on the current page, so any change to the visible set clears the selection.
    const selectionResetKey = JSON.stringify([
        pagination.pageIndex,
        pagination.pageSize,
        search,
        statusFilter,
        sortVariables,
    ]);

    const totalCount = data?.product_aggregated?.[0]?.count?.id ?? 0;
    const products = (data?.product ?? []) as Product[];

    const handleBatchPrint = async (selectedProducts: Product[], clearSelection: () => void) => {
        if (await batchPrintLabels(printer, selectedProducts, productLabelTemplate, notify)) clearSelection();
    };

    return (
        <>
            <PageHeadbar title="Library Products" icon={<HugeiconsIcon icon={FlipPhoneIcon}/>}>
                <Button nativeButton={false} render={<Link href="/products/new"/>}>
                    <HugeiconsIcon icon={WandSparkles} data-icon="inline-start"/>
                    Create New
                </Button>
            </PageHeadbar>

            <div className="flex flex-col gap-4">
                {error && <QueryError subject="products" error={error} onRetry={() => refetch()}/>}
                <DataTable
                    columns={columns}
                    data={products}
                    getRowId={getProductRowId}
                    isLoading={loading}
                    pagination={pagination}
                    onPaginationChange={onPaginationChange}
                    rowCount={totalCount}
                    manualPagination
                    sorting={sorting}
                    onSortingChange={onSortingChange}
                    manualSorting
                    toolbar={(table) => (
                        <>
                            <DataTableSelectionReset table={table} resetKey={selectionResetKey}/>
                            <DataTableToolbar
                                table={table}
                                searchPlaceholder="Search by ID, URI, IMEI, model or brand..."
                                searchValue={searchInput}
                                onSearchChange={setSearchInput}
                                statusValue={statusFilter}
                                onStatusChange={setStatusFilter}
                                onReset={reset}
                            />
                        </>
                    )}
                    renderBatchActions={(selectedProducts, clearSelection) => (
                        <>
                            <Button
                                size="sm"
                                onClick={() => setLocationBatch({
                                    productIds: selectedProducts.map((product) => product.id),
                                    clearSelection,
                                })}
                            >
                                <HugeiconsIcon icon={Location08Icon}/>
                                Set Location
                            </Button>
                            <Button
                                size="sm"
                                onClick={() => handleBatchPrint(selectedProducts, clearSelection)}
                                disabled={isPrinting}
                                className="gap-1.5"
                            >
                                {isPrinting ? (
                                    <HugeiconsIcon
                                        icon={Loading03Icon}
                                        className="size-4 animate-spin"
                                    />
                                ) : (
                                    <HugeiconsIcon icon={PrinterIcon} className="size-4"/>
                                )}
                                Print {selectedProducts.length} Label
                                {selectedProducts.length > 1 ? 's' : ''}
                            </Button>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={clearSelection}
                                disabled={isPrinting}
                            >
                                Deselect All
                            </Button>
                        </>
                    )}
                />
            </div>
            {locationBatch && (
                <ChangeProductLocationDialog
                    productIds={locationBatch.productIds}
                    open
                    onOpenChange={(open) => {
                        if (!open) setLocationBatch(null);
                    }}
                    onLocationChanged={() => locationBatch.clearSelection()}
                />
            )}
        </>
    );
}
