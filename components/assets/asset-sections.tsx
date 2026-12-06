'use client';

import React from 'react';
import {useQuery} from '@apollo/client/react';
import type {PaginationState, SortingState} from '@tanstack/react-table';
import {DataTable} from '@/components/data-table';
import {type Asset, columns as assetColumns} from '@/app/assets/columns';
import {ASSETS_QUERY, LOCATION_ASSETS_QUERY} from '@/app/assets/queries';
import {QueryError} from '@/components/query-error';

function useAssetTableState() {
    const [pagination, setPagination] = React.useState<PaginationState>({pageIndex: 0, pageSize: 20});
    const [sorting, setSorting] = React.useState<SortingState>([{id: 'id', desc: false}]);
    const sort = React.useMemo(() => {
        const fields = sorting.map((item) => (item.desc ? `-${item.id}` : item.id));
        if (!fields.some((field) => field.replace(/^-/, '') === 'id')) fields.push('id');
        return fields;
    }, [sorting]);
    const handleSortingChange = (updater: React.SetStateAction<SortingState>) => {
        setSorting(updater);
        setPagination((prev) => ({...prev, pageIndex: 0}));
    };

    return {pagination, setPagination, sorting, handleSortingChange, sort};
}

type AssetSectionProps = {
    headingId: string;
    heading: string;
    assets: Asset[];
    count: number;
    loading: boolean;
    error?: Error;
    onRetry: () => Promise<unknown>;
    table: ReturnType<typeof useAssetTableState>;
};

// Hidden until there is something to show, like the location page's product section.
function AssetSection({headingId, heading, assets, count, loading, error, onRetry, table}: AssetSectionProps) {
    if (!loading && !error && count === 0 && assets.length === 0) return null;

    return (
        <section aria-labelledby={headingId} className="space-y-3">
            <div>
                <h2 id={headingId} className="text-lg font-semibold">{heading}</h2>
            </div>
            {error ? (
                <QueryError subject="assets" error={error} onRetry={onRetry}/>
            ) : (
                <DataTable
                    columns={assetColumns}
                    data={assets}
                    getRowId={(asset) => asset.id}
                    isLoading={loading}
                    pagination={table.pagination}
                    onPaginationChange={table.setPagination}
                    rowCount={count}
                    manualPagination
                    sorting={table.sorting}
                    onSortingChange={table.handleSortingChange}
                    manualSorting
                />
            )}
        </section>
    );
}

/** Assets recorded at a location. Key it by location ID so paging resets when the location changes. */
export function LocationAssetsSection({locationId}: { locationId: string }) {
    const table = useAssetTableState();
    const {data, loading, error, refetch} = useQuery(LOCATION_ASSETS_QUERY, {
        variables: {
            id: locationId,
            limit: table.pagination.pageSize,
            page: table.pagination.pageIndex + 1,
            sort: table.sort,
        },
        notifyOnNetworkStatusChange: true,
    });
    const location = data?.archive_location_by_id;
    const assets = location?.assets?.filter((asset): asset is Asset => asset !== null) ?? [];

    return (
        <AssetSection
            headingId="assets-heading"
            heading="Has Assets..."
            assets={assets}
            count={location?.assets_func?.count ?? 0}
            loading={loading}
            error={error}
            onRetry={() => refetch()}
            table={table}
        />
    );
}

/** Assets linked to a product. Key it by product ID so paging resets when the product changes. */
export function ProductAssetsSection({productId}: { productId: string }) {
    const table = useAssetTableState();
    const {data, loading, error, refetch} = useQuery(ASSETS_QUERY, {
        variables: {
            limit: table.pagination.pageSize,
            page: table.pagination.pageIndex + 1,
            filter: {product: {id: {_eq: productId}}},
            sort: table.sort,
        },
        notifyOnNetworkStatusChange: true,
    });

    return (
        <AssetSection
            headingId="product-assets-heading"
            heading="Linked Assets..."
            assets={data?.asset ?? []}
            count={data?.asset_aggregated?.[0]?.count?.id ?? 0}
            loading={loading}
            error={error}
            onRetry={() => refetch()}
            table={table}
        />
    );
}
