'use client';

import React from 'react';
import Link from 'next/link';
import {DataTable} from '@/components/data-table';
import {DataTableToolbar} from '@/components/data-table-toolbar';
import {useQuery} from '@apollo/client/react';
import {useSearchParams} from 'next/navigation';
import PageHeadbar from '@/components/page-headbar';
import {Button} from '@/components/ui/button';
import {HugeiconsIcon} from '@hugeicons/react';
import {LandPlotIcon, Loading03Icon, PrinterIcon, WandSparkles} from '@hugeicons/core-free-icons';
import {ToggleGroup, ToggleGroupItem} from '@/components/ui/toggle-group';
import {buildLocationFilterVariables, LOCATION_LIST_QUERY} from './location-queries';
import {createLocationColumns, type Location} from './columns';
import {LocationTree} from './location-tree';
import {usePrinter} from '@/hooks/use-printer';
import {toast} from '@/components/ui/toast';
import {locationLabelTemplate} from '@/lib/printer/label-templates';
import {QueryError} from '@/components/query-error';
import {useListUrlState} from '@/hooks/use-list-url-state';
import type {ListStateDefaults} from '@/lib/list-url-state';

type LocationView = 'list' | 'tree';

const listDefaults: ListStateDefaults = {
    filterParam: 'status',
    filter: 'all',
    pageSize: 20,
    sorting: [{id: 'name', desc: false}],
};

export default function Page() {
    const searchParams = useSearchParams();
    const viewMode: LocationView = searchParams.get('view') === 'tree' ? 'tree' : 'list';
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
    const {isConnected, isPrinting, printBatchLabels} = usePrinter();

    const setViewMode = (view: LocationView) => {
        const params = new URLSearchParams(window.location.search);
        if (view === 'list') params.delete('view');
        else params.set('view', view);
        const query = params.toString();
        window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
    };

    const filterVariables = React.useMemo(
        () => buildLocationFilterVariables(null, search, statusFilter),
        [search, statusFilter],
    );

    const sortVariables = React.useMemo(() => {
        const sort = sorting.length > 0 ? sorting : [{id: 'name', desc: false}];
        const fields = sort.map((item) => (item.desc ? `-${item.id}` : item.id));
        if (!fields.some((field) => field.replace(/^-/, '') === 'id')) fields.push('id');
        return fields;
    }, [sorting]);

    const locationsQuery = useQuery(LOCATION_LIST_QUERY, {
        variables: {
            limit: pagination.pageSize,
            page: pagination.pageIndex + 1,
            search: search.trim() || undefined,
            filter: filterVariables,
            sort: sortVariables,
        },
        skip: viewMode !== 'list',
        notifyOnNetworkStatusChange: true,
    });

    const columns = React.useMemo(() => createLocationColumns(reset), [reset]);

    const locations = locationsQuery.data?.archive_location ?? [];
    const totalCount = locationsQuery.data?.archive_location_aggregated?.[0]?.count?.id ?? 0;

    const handleBatchPrint = async (selectedLocations: Location[], clearSelection: () => void) => {
        if (!isConnected) {
            toast.add({
                type: 'error',
                description: 'Printer is not connected. Please connect via printer settings in the sidebar.'
            });
            return;
        }

        try {
            const result = await printBatchLabels(selectedLocations, locationLabelTemplate);
            if (result.success > 0) {
                toast.add({
                    type: 'success',
                    description: `Printed ${result.success} label${result.success > 1 ? 's' : ''}${
                        result.failed > 0 ? ` (${result.failed} failed)` : ''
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
            <PageHeadbar title="Archive Locations" icon={<HugeiconsIcon icon={LandPlotIcon}/>}>
                <Button nativeButton={false} render={<Link href="/locations/new"/>}>
                    <HugeiconsIcon icon={WandSparkles} data-icon="inline-start"/>
                    Create New
                </Button>
            </PageHeadbar>

            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-4">
                    <span className="text-sm font-medium">View</span>
                    <ToggleGroup
                        aria-label="Location view"
                        multiple={false}
                        value={[viewMode]}
                        variant="outline"
                        size="sm"
                        spacing={0}
                        onValueChange={(selection) => {
                            const nextView = selection[0];
                            if (nextView === 'list' || nextView === 'tree') setViewMode(nextView);
                        }}
                    >
                        <ToggleGroupItem value="list" aria-controls="locations-list-view">List</ToggleGroupItem>
                        <ToggleGroupItem value="tree" aria-controls="locations-tree-view">Tree</ToggleGroupItem>
                    </ToggleGroup>
                </div>

                <div id="locations-tree-view" hidden={viewMode !== 'tree'}>
                    <div className="flex flex-col gap-4">
                        <p className="text-sm text-muted-foreground">
                            The tree shows the unfiltered, root-reachable hierarchy in name order. Use list view for
                            global search and status filters.
                        </p>
                        <LocationTree active={viewMode === 'tree'}/>
                    </div>
                </div>

                <div id="locations-list-view" hidden={viewMode !== 'list'}>
                    <div className="flex flex-col gap-4">
                        {locationsQuery.error && (
                            <QueryError subject="locations" error={locationsQuery.error}
                                        onRetry={() => locationsQuery.refetch()}/>
                        )}

                        <DataTable
                            columns={columns}
                            data={locations}
                            getRowId={(location) => location.id}
                            isLoading={locationsQuery.loading}
                            pagination={pagination}
                            onPaginationChange={onPaginationChange}
                            rowCount={totalCount}
                            manualPagination
                            sorting={sorting}
                            onSortingChange={onSortingChange}
                            manualSorting
                            toolbar={(table) => (
                                <DataTableToolbar
                                    table={table}
                                    searchPlaceholder="Search locations..."
                                    searchValue={searchInput}
                                    onSearchChange={setSearchInput}
                                    statusValue={statusFilter}
                                    onStatusChange={setStatusFilter}
                                    statusOptions={[
                                        {label: 'All Statuses', value: 'all'},
                                        {label: 'Published', value: 'published'},
                                        {label: 'Draft', value: 'draft'},
                                        {label: 'Deleted', value: 'deleted'},
                                    ]}
                                    onReset={reset}
                                />
                            )}
                            renderBatchActions={(selectedLocations, clearSelection) => (
                                <>
                                    <Button
                                        size="sm"
                                        onClick={() => handleBatchPrint(selectedLocations, clearSelection)}
                                        disabled={isPrinting}
                                        className="gap-1.5"
                                    >
                                        {isPrinting ? (
                                            <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin"/>
                                        ) : (
                                            <HugeiconsIcon icon={PrinterIcon} className="size-4"/>
                                        )}
                                        Print {selectedLocations.length} Label
                                        {selectedLocations.length > 1 ? 's' : ''}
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
                </div>
            </div>
        </>
    );
}
