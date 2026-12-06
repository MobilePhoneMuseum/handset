'use client';

import React from 'react';
import Link from 'next/link';
import {useParams, useRouter} from 'next/navigation';
import {useQuery} from '@apollo/client/react';
import type {OnChangeFn, PaginationState, SortingState} from '@tanstack/react-table';
import {DataTable} from '@/components/data-table';
import PageHeadbar from '@/components/page-headbar';
import {HugeiconsIcon} from '@hugeicons/react';
import {
    ClipboardCopyIcon,
    Location02Icon,
    Location08Icon,
    Menu01Icon,
    PrinterIcon,
    TaskDone01Icon,
} from '@hugeicons/core-free-icons';
import {Skeleton} from '@/components/ui/skeleton';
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
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {Button} from '@/components/ui/button';
import {ChangeLocationParentDialog} from '@/components/locations/change-location-parent-dialog';
import {location_slug} from "@/lib/location-slug";
import {usePrinter} from '@/hooks/use-printer';
import {toast} from '@/components/ui/toast';
import {locationLabelTemplate} from '@/lib/printer/label-templates';
import {LabelPreviewDialog} from '@/components/printer/label-preview-dialog';
import {getLocationTitle, LocationSummaryCard} from '@/components/locations/location-summary-card';
import {copyToClipboard} from '@/lib/clipboard';
import type {Notify} from '@/lib/notify';
import {quickPrintLabel} from '@/lib/printer/quick-print';
import {LocationAssetsSection} from '@/components/assets/asset-sections';
import {QueryError} from '@/components/query-error';
import {SummaryCardSkeleton} from '@/components/summary-card-skeleton';
import {useDocumentTitle} from '@/hooks/use-document-title';

const notify: Notify = (notification) => toast.add(notification);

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

    const sortVariables = React.useMemo(() => {
        const sort = sorting.length > 0 ? sorting : [{id: 'name', desc: false}];
        const fields = sort.map((item) => (item.desc ? `-${item.id}` : item.id));
        if (!fields.some((field) => field.replace(/^-/, '') === 'id')) fields.push('id');
        return fields;
    }, [sorting]);
    const childFilter = React.useMemo(
        () => buildLocationFilterVariables(locationId, '', 'all'),
        [locationId],
    );
    const productSortVariables = React.useMemo(() => {
        const sort = productSorting.length > 0 ? productSorting : [{id: 'id', desc: false}];
        const fields = sort.map((item) => (item.desc ? `-${item.id}` : item.id));
        if (!fields.some((field) => field.replace(/^-/, '') === 'id')) fields.push('id');
        return fields;
    }, [productSorting]);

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
    const showChildrenSection = childrenQuery.loading || Boolean(childrenQuery.error) || childCount > 0 || children.length > 0;
    const showProductsSection = productsQuery.loading || Boolean(productsQuery.error) || productCount > 0 || products.length > 0;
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

                        {showChildrenSection && <section aria-labelledby="contains-heading" className="space-y-3">
                            <div>
                                <h2 id="contains-heading" className="text-lg font-semibold">Contains...</h2>
                                <p className="text-sm text-muted-foreground">
                                    Locations belonging to {location.name || 'this location'}.
                                </p>
                            </div>
                            {childrenQuery.error ? (
                                <QueryError subject="contained locations" error={childrenQuery.error}
                                            onRetry={() => childrenQuery.refetch()}/>
                            ) : childrenQuery.loading ? (
                                <LocationSectionSkeleton label="Loading contained locations"
                                                         columnCount={columns.length}/>
                            ) : (
                                <DataTable
                                    columns={columns}
                                    data={children}
                                    pagination={pagination}
                                    onPaginationChange={setPagination}
                                    rowCount={childCount}
                                    manualPagination
                                    sorting={sorting}
                                    onSortingChange={handleSortingChange}
                                    manualSorting
                                />
                            )}
                        </section>}

                        {showProductsSection && <section aria-labelledby="products-heading" className="space-y-3">
                            <div>
                                <h2 id="products-heading" className="text-lg font-semibold">Has Products...</h2>
                            </div>
                            {productsQuery.error ? (
                                <QueryError subject="contained products" error={productsQuery.error}
                                            onRetry={() => productsQuery.refetch()}/>
                            ) : productsQuery.loading ? (
                                <LocationSectionSkeleton label="Loading contained products"
                                                         columnCount={productColumns.length}/>
                            ) : (
                                <DataTable
                                    columns={productColumns}
                                    data={products}
                                    pagination={productPagination}
                                    onPaginationChange={handleProductPaginationChange}
                                    rowCount={productCount}
                                    manualPagination
                                    sorting={productSorting}
                                    onSortingChange={handleProductSortingChange}
                                    manualSorting
                                />
                            )}
                        </section>}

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
    const [previewOpen, setPreviewOpen] = React.useState(false);
    const router = useRouter();
    const printer = usePrinter();

    const handleQuickPrint = () => quickPrintLabel(printer, location, locationLabelTemplate, 1, notify);
    const handleCopyUri = () => copyToClipboard(location_slug + encodeURIComponent(location.id), notify);

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger
                    render={<Button variant="outline"><HugeiconsIcon icon={Menu01Icon}/> Actions...</Button>}
                />
                <DropdownMenuContent>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Copy</DropdownMenuLabel>
                        <DropdownMenuItem
                            onClick={handleCopyUri}
                        >
                            <HugeiconsIcon icon={ClipboardCopyIcon}/> Copy URI
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Quick Modify</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => setParentDialogOpen(true)}>
                            <HugeiconsIcon icon={Location02Icon} data-icon="inline-start"/> Parent Location
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Print</DropdownMenuLabel>
                        <DropdownMenuItem onClick={handleQuickPrint}>
                            <HugeiconsIcon icon={PrinterIcon}/> Quick Tag (print 1 label)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setPreviewOpen(true)}>
                            <HugeiconsIcon icon={PrinterIcon}/> Preview &amp; Print...
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Audit</DropdownMenuLabel>
                        <DropdownMenuItem
                            onClick={() => router.push(`/location/${encodeURIComponent(location.id)}/audit`)}>
                            <HugeiconsIcon icon={TaskDone01Icon}/> Audit Location
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                </DropdownMenuContent>
            </DropdownMenu>
            <LabelPreviewDialog
                item={location}
                template={locationLabelTemplate}
                open={previewOpen}
                onOpenChange={setPreviewOpen}
            />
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

function LocationSectionSkeleton({label, columnCount}: { label: string; columnCount: number }) {
    // Phones only get the first two columns; the rest appear from sm.
    const style = {'--skeleton-cols': `repeat(${Math.max(columnCount, 1)}, minmax(0, 1fr))`} as React.CSSProperties;
    const gridClassName = 'grid grid-cols-2 gap-3 border-b p-3 sm:grid-cols-(--skeleton-cols)';
    const hiddenOnPhones = (index: number) => (index >= 2 ? ' max-sm:hidden' : '');

    return (
        <div role="status" aria-label={label} className="overflow-hidden rounded-none border">
            <div aria-hidden="true">
                <div className={gridClassName} style={style}>
                    {Array.from({length: columnCount}, (_, index) => (
                        <Skeleton key={`header-${index}`} className={`h-4 w-3/4 rounded-none${hiddenOnPhones(index)}`}/>
                    ))}
                </div>
                {Array.from({length: 4}, (_, rowIndex) => (
                    <div key={`row-${rowIndex}`} className={`${gridClassName} last:border-b-0`} style={style}>
                        {Array.from({length: columnCount}, (_, columnIndex) => (
                            <Skeleton key={`cell-${columnIndex}`}
                                      className={`h-5 w-full rounded-none${hiddenOnPhones(columnIndex)}`}/>
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
}
