'use client';

import React from 'react';
import Link from 'next/link';
import {DataTable} from '@/components/data-table';
import {DataTableToolbar} from '@/components/data-table-toolbar';
import {useQuery} from '@apollo/client/react';
import type {PaginationState, ReactTable, SortingState} from '@tanstack/react-table';
import PageHeadbar from '@/components/page-headbar';
import {Button} from '@/components/ui/button';
import {HugeiconsIcon} from '@hugeicons/react';
import {FlipPhoneIcon, Loading03Icon, Location08Icon, PrinterIcon, WandSparkles,} from '@hugeicons/core-free-icons';
import {gql} from '@/types/gql';
import {usePrinter} from '@/hooks/use-printer';
import {toast} from '@/components/ui/toast';
import {columns, type Product} from '@/app/products/columns';
import {productLabelTemplate} from '@/lib/printer/label-templates';
import {ChangeProductLocationDialog} from '@/components/products/change-product-location-dialog';
import {buildProductFilter} from '@/app/products/product-filter';
import {shortUrlHost} from '@/lib/location-slug';
import type {DataTableFeatures} from '@/components/data-table-features';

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

function SelectionReset({table, resetKey}: {
    table: ReactTable<DataTableFeatures, Product>;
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

const getProductRowId = (product: Product) => product.id;

export default function Page() {
    const [pagination, setPagination] = React.useState<PaginationState>({
        pageIndex: 0,
        pageSize: 20,
    });
    const [sorting, setSorting] = React.useState<SortingState>([]);
    const [searchInput, setSearchInput] = React.useState<string>('');
    const [debouncedSearch, setDebouncedSearch] = React.useState<string>('');
    const [statusFilter, setStatusFilter] = React.useState<string>('all');
    const [locationBatch, setLocationBatch] = React.useState<{
        productIds: string[];
        clearSelection: () => void;
    } | null>(null);

    const {isConnected, isPrinting, printBatchLabels} = usePrinter();

    React.useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchInput);
        }, 350);
        return () => clearTimeout(timer);
    }, [searchInput]);

    const handleSearchChange = (value: string) => {
        setSearchInput(value);
        setPagination((prev) => ({...prev, pageIndex: 0}));
    };

    const handleStatusChange = (value: string) => {
        setStatusFilter(value);
        setPagination((prev) => ({...prev, pageIndex: 0}));
    };

    const handleReset = () => {
        setSearchInput('');
        setDebouncedSearch('');
        setStatusFilter('all');
        setPagination((prev) => ({...prev, pageIndex: 0}));
    };

    const sortVariables = React.useMemo(() => {
        if (!sorting || !Array.isArray(sorting) || sorting.length === 0) return undefined;
        return sorting.map((s) => (s.desc ? `-${s.id}` : s.id));
    }, [sorting]);

    const filterVariables = React.useMemo(
        () => buildProductFilter(debouncedSearch, statusFilter, shortUrlHost),
        [debouncedSearch, statusFilter]
    );

    const {data, loading} = useQuery(GET_PRODUCTS, {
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
        debouncedSearch,
        statusFilter,
        sortVariables,
    ]);

    const totalCount = data?.product_aggregated?.[0]?.count?.id ?? 0;
    const products = (data?.product ?? []) as Product[];

    const handleBatchPrint = async (
        selectedProducts: Product[],
        clearSelection: () => void
    ) => {
        if (!isConnected) {
            toast.add({
                type: 'error',
                description: 'Printer is not connected. Please connect via printer settings in the sidebar.'
            });
            return;
        }

        try {
            const res = await printBatchLabels(selectedProducts, productLabelTemplate);
            if (res.success > 0) {
                toast.add({
                    type: 'success', description: `Printed ${res.success} label${res.success > 1 ? 's' : ''}${
                        res.failed > 0 ? ` (${res.failed} failed)` : ''
                    }`
                })
                clearSelection();
            } else {
                toast.add({type: 'error', description: 'Batch printing failed. Please check printer connection.'});
            }
        } catch {
            toast.add({type: 'error', description: 'An error occurred during batch printing.'});
        }
    };

    return (
        <>
            <PageHeadbar title="Library Products" icon={<HugeiconsIcon icon={FlipPhoneIcon}/>}>
                <span className="ml-3">
                  <Link href="/products/new">
                    <Button>
                      <HugeiconsIcon icon={WandSparkles}/>
                      Create New
                    </Button>
                  </Link>
                </span>
            </PageHeadbar>

            <div>
                <DataTable
                    columns={columns}
                    data={products}
                    getRowId={getProductRowId}
                    isLoading={loading}
                    pagination={pagination}
                    onPaginationChange={setPagination}
                    rowCount={totalCount}
                    manualPagination
                    sorting={sorting}
                    onSortingChange={setSorting}
                    manualSorting
                    toolbar={(table) => (
                        <>
                            <SelectionReset table={table} resetKey={selectionResetKey}/>
                            <DataTableToolbar
                                table={table}
                                searchPlaceholder="Search by ID, URI, IMEI, model or brand..."
                                searchValue={searchInput}
                                onSearchChange={handleSearchChange}
                                statusValue={statusFilter}
                                onStatusChange={handleStatusChange}
                                onReset={handleReset}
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
