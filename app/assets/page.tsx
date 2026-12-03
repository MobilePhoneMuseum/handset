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
import {Loading03Icon, Location08Icon, PackageIcon, PrinterIcon, WandSparkles,} from '@hugeicons/core-free-icons';
import {usePrinter} from '@/hooks/use-printer';
import {toast} from '@/components/ui/toast';
import {type Asset, columns} from '@/app/assets/columns';
import {ASSETS_QUERY} from '@/app/assets/queries';
import {buildAssetFilter} from '@/app/assets/asset-filter';
import {assetLabelTemplate} from '@/lib/printer/label-templates';
import {ChangeAssetLocationDialog} from '@/components/assets/change-asset-location-dialog';
import {shortUrlHost} from '@/lib/location-slug';
import {ASSET_LIFECYCLE_LABELS, ASSET_LIFECYCLES} from '@/lib/asset-lifecycle';
import type {DataTableFeatures} from '@/components/data-table-features';

const lifecycleOptions = [
    {label: 'All Lifecycles', value: 'all'},
    ...ASSET_LIFECYCLES.map((lifecycle) => ({label: ASSET_LIFECYCLE_LABELS[lifecycle], value: lifecycle})),
];

function SelectionReset({table, resetKey}: {
    table: ReactTable<DataTableFeatures, Asset>;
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

const getAssetRowId = (asset: Asset) => asset.id;

export default function Page() {
    const [pagination, setPagination] = React.useState<PaginationState>({
        pageIndex: 0,
        pageSize: 20,
    });
    const [sorting, setSorting] = React.useState<SortingState>([]);
    const [searchInput, setSearchInput] = React.useState<string>('');
    const [debouncedSearch, setDebouncedSearch] = React.useState<string>('');
    const [lifecycleFilter, setLifecycleFilter] = React.useState<string>('all');
    const [locationBatch, setLocationBatch] = React.useState<{
        assetIds: string[];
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

    const handleLifecycleChange = (value: string) => {
        setLifecycleFilter(value);
        setPagination((prev) => ({...prev, pageIndex: 0}));
    };

    const handleReset = () => {
        setSearchInput('');
        setDebouncedSearch('');
        setLifecycleFilter('all');
        setPagination((prev) => ({...prev, pageIndex: 0}));
    };

    const sortVariables = React.useMemo(() => {
        if (sorting.length === 0) return undefined;
        return sorting.map((s) => (s.desc ? `-${s.id}` : s.id));
    }, [sorting]);

    const filterVariables = React.useMemo(
        () => buildAssetFilter(debouncedSearch, lifecycleFilter, shortUrlHost),
        [debouncedSearch, lifecycleFilter]
    );

    const {data, loading, error} = useQuery(ASSETS_QUERY, {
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
        lifecycleFilter,
        sortVariables,
    ]);

    const totalCount = data?.asset_aggregated?.[0]?.count?.id ?? 0;
    const assets = data?.asset ?? [];

    const handleBatchPrint = async (selectedAssets: Asset[], clearSelection: () => void) => {
        if (!isConnected) {
            toast.add({
                type: 'error',
                description: 'Printer is not connected. Please connect via printer settings in the sidebar.'
            });
            return;
        }

        try {
            const res = await printBatchLabels(selectedAssets, assetLabelTemplate);
            if (res.success > 0) {
                toast.add({
                    type: 'success', description: `Printed ${res.success} label${res.success > 1 ? 's' : ''}${
                        res.failed > 0 ? ` (${res.failed} failed)` : ''
                    }`
                });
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
            <PageHeadbar title="Assets" icon={<HugeiconsIcon icon={PackageIcon}/>}>
                <span className="ml-3">
                  <Link href="/assets/new">
                    <Button>
                      <HugeiconsIcon icon={WandSparkles}/>
                      Create New
                    </Button>
                  </Link>
                </span>
            </PageHeadbar>

            <div>
                {error && (
                    <p role="alert" className="p-4 text-sm text-destructive">
                        Unable to load assets: {error.message}
                    </p>
                )}
                <DataTable
                    columns={columns}
                    data={assets}
                    getRowId={getAssetRowId}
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
                                searchPlaceholder="Search by ID, URI, name, type or serial..."
                                searchValue={searchInput}
                                onSearchChange={handleSearchChange}
                                statusValue={lifecycleFilter}
                                onStatusChange={handleLifecycleChange}
                                statusOptions={lifecycleOptions}
                                onReset={handleReset}
                            />
                        </>
                    )}
                    renderBatchActions={(selectedAssets, clearSelection) => (
                        <>
                            <Button
                                size="sm"
                                onClick={() => setLocationBatch({
                                    assetIds: selectedAssets.map((asset) => asset.id),
                                    clearSelection,
                                })}
                            >
                                <HugeiconsIcon icon={Location08Icon}/>
                                Set Location
                            </Button>
                            <Button
                                size="sm"
                                onClick={() => handleBatchPrint(selectedAssets, clearSelection)}
                                disabled={isPrinting}
                                className="gap-1.5"
                            >
                                {isPrinting ? (
                                    <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin"/>
                                ) : (
                                    <HugeiconsIcon icon={PrinterIcon} className="size-4"/>
                                )}
                                Print {selectedAssets.length} Label
                                {selectedAssets.length > 1 ? 's' : ''}
                            </Button>
                            <Button variant="ghost" size="sm" onClick={clearSelection} disabled={isPrinting}>
                                Deselect All
                            </Button>
                        </>
                    )}
                />
            </div>
            {locationBatch && (
                <ChangeAssetLocationDialog
                    assetIds={locationBatch.assetIds}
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
