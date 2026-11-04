'use client';

import React from 'react';
import {DataTable} from '@/components/data-table';
import {DataTableToolbar} from '@/components/data-table-toolbar';
import {useQuery} from '@apollo/client/react';
import type {OnChangeFn, PaginationState, SortingState} from '@tanstack/react-table';
import PageHeadbar from '@/components/page-headbar';
import {HugeiconsIcon} from '@hugeicons/react';
import {LandPlotIcon} from '@hugeicons/core-free-icons';
import {buildLocationFilterVariables, LOCATION_LIST_QUERY} from './location-queries';
import {createLocationColumns} from './columns';

export default function Page() {
    const [pagination, setPagination] = React.useState<PaginationState>({
        pageIndex: 0,
        pageSize: 20,
    });
    const [sorting, setSorting] = React.useState<SortingState>([{id: 'name', desc: false}]);
    const [searchInput, setSearchInput] = React.useState<string>('');
    const [debouncedSearch, setDebouncedSearch] = React.useState<string>('');
    const [statusFilter, setStatusFilter] = React.useState<string>('all');

    React.useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchInput);
        }, 350);
        return () => clearTimeout(timer);
    }, [searchInput]);

    const handleSearchChange = (value: string) => {
        setSearchInput(value);
        if (!value) setDebouncedSearch('');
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

    const handleSortingChange: OnChangeFn<SortingState> = (updater) => {
        setSorting(updater);
        setPagination((prev) => ({...prev, pageIndex: 0}));
    };

    const filterVariables = React.useMemo(
        () => buildLocationFilterVariables(null, debouncedSearch, statusFilter),
        [debouncedSearch, statusFilter],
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
            search: debouncedSearch.trim() || undefined,
            filter: filterVariables,
            sort: sortVariables,
        },
        notifyOnNetworkStatusChange: true,
    });

    const resetFilters = React.useCallback(() => {
        setSearchInput('');
        setDebouncedSearch('');
        setStatusFilter('all');
        setPagination((prev) => ({...prev, pageIndex: 0}));
    }, []);
    const columns = React.useMemo(() => createLocationColumns(resetFilters), [resetFilters]);

    const locations = locationsQuery.data?.archive_location ?? [];
    const totalCount = locationsQuery.data?.archive_location_aggregated?.[0]?.count?.id ?? 0;

    return (
        <>
            <PageHeadbar title="Archive Locations" icon={<HugeiconsIcon icon={LandPlotIcon}/>}/>

            <div className="space-y-4 p-4">
                {locationsQuery.error && (
                    <p role="alert" className="text-sm text-destructive">
                        Unable to load locations: {locationsQuery.error.message}
                    </p>
                )}

                {!locationsQuery.error && (
                    <DataTable
                        columns={columns}
                        data={locations}
                        isLoading={locationsQuery.loading}
                        pagination={pagination}
                        onPaginationChange={setPagination}
                        rowCount={totalCount}
                        manualPagination
                        sorting={sorting}
                        onSortingChange={handleSortingChange}
                        manualSorting
                        toolbar={(table) => (
                            <DataTableToolbar
                                table={table}
                                searchPlaceholder="Search locations..."
                                searchValue={searchInput}
                                onSearchChange={handleSearchChange}
                                statusValue={statusFilter}
                                onStatusChange={handleStatusChange}
                                statusOptions={[
                                    {label: 'All Statuses', value: 'all'},
                                    {label: 'Published', value: 'published'},
                                    {label: 'Draft', value: 'draft'},
                                    {label: 'Deleted', value: 'deleted'},
                                ]}
                                onReset={handleReset}
                            />
                        )}
                    />
                )}
            </div>
        </>
    );
}
