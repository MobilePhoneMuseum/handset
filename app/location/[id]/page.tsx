'use client';

import React from 'react';
import Link from 'next/link';
import {useParams, useRouter} from 'next/navigation';
import {useQuery} from '@apollo/client/react';
import type {OnChangeFn, PaginationState, SortingState} from '@tanstack/react-table';
import {DataTable} from '@/components/data-table';
import PageHeadbar from '@/components/page-headbar';
import {HugeiconsIcon} from '@hugeicons/react';
import {Location02Icon, Location08Icon, TaskDone01Icon} from '@hugeicons/core-free-icons';
import {
    buildLocationFilterVariables,
    LOCATION_LIST_QUERY,
    LOCATION_PARENT_QUERY,
    LOCATION_PRODUCTS_QUERY,
    type LocationDetails,
} from '@/app/locations/location-queries';
import {createLocationColumns} from '@/app/locations/columns';
import {LocationBreadcrumb} from '@/app/locations/location-breadcrumb';
import {columns as productColumns, type Product} from '@/app/products/columns';
import {DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel} from '@/components/ui/dropdown-menu';
import {RecordActionsMenu} from '@/components/record-actions-menu';
import {ChangeLocationParentDialog} from '@/components/locations/change-location-parent-dialog';
import {location_slug} from "@/lib/location-slug";
import {locationLabelTemplate} from '@/lib/printer/label-templates';
import {getLocationTitle, LocationSummaryCard} from '@/components/locations/location-summary-card';
import {LocationAssetsSection} from '@/components/assets/asset-sections';
import {QueryError} from '@/components/query-error';
import {SummaryCardSkeleton} from '@/components/summary-card-skeleton';
import {useDocumentTitle} from '@/hooks/use-document-title';
import {toSortFields} from '@/lib/sort-fields';

const initialProductPagination: PaginationState = {pageIndex: 0, pageSize: 20};

export default function LocationPage() {
    const params = useParams<{ id: string }>();
    const locationId = params.id;
    const [pagination, setPagination] = React.useState<PaginationState>({pageIndex: 0, pageSize: 20});
    const [sorting, setSorting] = React.useState<SortingState>([{id: 'name', desc: false}]);
    const [productPaginationState, setProductPaginationState] = React.useState({
        locationId,
        pagination: initialProductPagination,
    });
    const [productSorting, setProductSorting] = React.useState<SortingState>([{id: 'id', desc: false}]);
    const productPagination = productPaginationState.locationId === locationId
        ? productPaginationState.pagination
        : initialProductPagination;

    const sortVariables = React.useMemo(
        () => toSortFields(sorting.length > 0 ? sorting : [{id: 'name', desc: false}], {tiebreak: true}),
        [sorting],
    );
    const childFilter = React.useMemo(
        () => buildLocationFilterVariables(locationId, '', 'all'),
        [locationId],
    );
    const productSortVariables = React.useMemo(
        () => toSortFields(productSorting, {tiebreak: true}),
        [productSorting],
    );

    const locationQuery = useQuery(LOCATION_PARENT_QUERY, {
        variables: {id: locationId},
    });
    const location = locationQuery.data?.archive_location_by_id;
    const childrenQuery = useQuery(LOCATION_LIST_QUERY, {
        variables: {
            limit: pagination.pageSize,
            page: pagination.pageIndex + 1,
            filter: childFilter,
            sort: sortVariables,
        },
        skip: !location,
        notifyOnNetworkStatusChange: true,
    });
    const handleProductPaginationChange = React.useCallback<OnChangeFn<PaginationState>>((updater) => {
        setProductPaginationState((current) => {
            const currentPagination = current.locationId === locationId
                ? current.pagination
                : initialProductPagination;
            return {
                locationId,
                pagination: typeof updater === 'function' ? updater(currentPagination) : updater,
            };
        });
    }, [locationId]);
    const productsQuery = useQuery(LOCATION_PRODUCTS_QUERY, {
        variables: {
            id: locationId,
            limit: productPagination.pageSize,
            page: productPagination.pageIndex + 1,
            sort: productSortVariables,
        },
        skip: !location,
        notifyOnNetworkStatusChange: true,
    });

    const handleSortingChange: OnChangeFn<SortingState> = (updater) => {
        setSorting(updater);
        setPagination((prev) => ({...prev, pageIndex: 0}));
    };
    const handleLocationNavigate = React.useCallback(() => {
        setPagination((prev) => ({...prev, pageIndex: 0}));
        handleProductPaginationChange((prev) => ({...prev, pageIndex: 0}));
    }, [handleProductPaginationChange]);
    const handleProductSortingChange: OnChangeFn<SortingState> = (updater) => {
        setProductSorting(updater);
        handleProductPaginationChange((prev) => ({...prev, pageIndex: 0}));
    };
    const columns = React.useMemo(() => createLocationColumns(handleLocationNavigate), [handleLocationNavigate]);

    const children = childrenQuery.data?.archive_location ?? [];
    const childCount = childrenQuery.data?.archive_location_aggregated?.[0]?.count?.id ?? 0;
    const products = productsQuery.data?.archive_location_by_id?.contains_products?.filter(
        (product): product is Product => product !== null,
    ) ?? [];
    const productCount = productsQuery.data?.archive_location_by_id?.contains_products_func?.count ?? 0;
    const locationMissing = Boolean(locationId && !locationQuery.loading && !locationQuery.error && !location);
    useDocumentTitle(location ? getLocationTitle(location) : undefined);

    return (
        <>
            <PageHeadbar
                title={location ? `${location.type ?? 'Location'} - ${getLocationTitle(location)}` : 'Location'}
                icon={<HugeiconsIcon icon={Location08Icon}/>}
            >
                {location && <LocationPageActions key={location.id} location={location}/>}
            </PageHeadbar>

            <main className="space-y-6 p-4">
                <LocationBreadcrumb
                    locationId={locationId}
                    location={location}
                    loading={locationQuery.loading}
                    onNavigate={handleLocationNavigate}
                />

                {locationQuery.loading && !location && <SummaryCardSkeleton label="Loading location"/>}
                {locationQuery.error && (
                    <QueryError subject="this location" error={locationQuery.error}
                                onRetry={() => locationQuery.refetch()}/>
                )}
                {locationMissing && (
                    <div role="alert" className="space-y-2 text-sm text-destructive">
                        <p>This location is missing or you do not have permission to view it.</p>
                        <Link href="/locations" className="text-primary underline">Return to locations</Link>
                    </div>
                )}

                {location && (
                    <>
                        <LocationSummaryCard location={location}/>

                        <section aria-labelledby="contains-heading" className="space-y-3">
                            <div>
                                <h2 id="contains-heading" className="text-lg font-semibold">Contains...</h2>
                                <p className="text-sm text-muted-foreground">
                                    Locations belonging to {location.name || 'this location'}.
                                </p>
                            </div>
                            {childrenQuery.error ? (
                                <QueryError subject="contained locations" error={childrenQuery.error}
                                            onRetry={() => childrenQuery.refetch()}/>
                            ) : (
                                <DataTable
                                    columns={columns}
                                    data={children}
                                    isLoading={childrenQuery.loading}
                                    empty={{
                                        title: 'No locations inside',
                                        description: `Locations placed in ${location.name || 'this location'} will be listed here.`,
                                    }}
                                    pagination={pagination}
                                    onPaginationChange={setPagination}
                                    rowCount={childCount}
                                    manualPagination
                                    sorting={sorting}
                                    onSortingChange={handleSortingChange}
                                    manualSorting
                                />
                            )}
                        </section>

                        <section aria-labelledby="products-heading" className="space-y-3">
                            <div>
                                <h2 id="products-heading" className="text-lg font-semibold">Has Products...</h2>
                            </div>
                            {productsQuery.error ? (
                                <QueryError subject="contained products" error={productsQuery.error}
                                            onRetry={() => productsQuery.refetch()}/>
                            ) : (
                                <DataTable
                                    columns={productColumns}
                                    data={products}
                                    isLoading={productsQuery.loading}
                                    empty={{
                                        title: 'No products here',
                                        description: 'Products moved to this location will be listed here.',
                                    }}
                                    pagination={productPagination}
                                    onPaginationChange={handleProductPaginationChange}
                                    rowCount={productCount}
                                    manualPagination
                                    sorting={productSorting}
                                    onSortingChange={handleProductSortingChange}
                                    manualSorting
                                />
                            )}
                        </section>

                        <LocationAssetsSection key={location.id} locationId={location.id}/>
                    </>
                )}
            </main>
        </>
    );
}

function LocationPageActions({location}: {
    location: LocationDetails;
}) {
    const [parentDialogOpen, setParentDialogOpen] = React.useState(false);
    const router = useRouter();

    return (
        <>
            <RecordActionsMenu
                item={location}
                uri={location_slug + encodeURIComponent(location.id)}
                template={locationLabelTemplate}
                quickTagCount={1}
                modify={{label: 'Parent Location', icon: Location02Icon, onSelect: () => setParentDialogOpen(true)}}
            >
                <DropdownMenuGroup>
                    <DropdownMenuLabel>Audit</DropdownMenuLabel>
                    <DropdownMenuItem
                        onClick={() => router.push(`/location/${encodeURIComponent(location.id)}/audit`)}>
                        <HugeiconsIcon icon={TaskDone01Icon}/> Audit Location
                    </DropdownMenuItem>
                </DropdownMenuGroup>
            </RecordActionsMenu>
            <ChangeLocationParentDialog
                key={location.id}
                locationId={location.id}
                locationName={getLocationTitle(location)}
                canRemoveParent={Boolean(location.location)}
                open={parentDialogOpen}
                onOpenChange={setParentDialogOpen}
            />
        </>
    );
}
