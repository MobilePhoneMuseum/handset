'use client';

import React from 'react';
import Link from 'next/link';
import {useParams} from 'next/navigation';
import {useQuery} from '@apollo/client/react';
import type {OnChangeFn, PaginationState, SortingState} from '@tanstack/react-table';
import {DataTable} from '@/components/data-table';
import PageHeadbar from '@/components/page-headbar';
import {HugeiconsIcon} from '@hugeicons/react';
import {ClipboardCopyIcon, Location02Icon, Location08Icon, Menu01Icon, PrinterIcon} from '@hugeicons/core-free-icons';
import {StatusBadge} from '@/components/status-badge';
import {getLocationStatusLabel} from '@/app/locations/location-status';
import {getLocationTypeLabel} from '@/lib/location-type';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Skeleton} from '@/components/ui/skeleton';
import {
    buildLocationFilterVariables,
    LOCATION_LIST_QUERY,
    LOCATION_PARENT_QUERY,
    LOCATION_PRODUCTS_QUERY,
    type LocationParentQueryResult,
} from '@/app/locations/location-queries';
import {createLocationColumns} from '@/app/locations/columns';
import {LocationBreadcrumb} from '@/app/locations/location-breadcrumb';
import {columns as productColumns, type Product} from '@/app/products/columns';
import env from "@/lib/env";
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

    return (
        <>
            <PageHeadbar
                title={(location?.type ?? 'Location') + ' - ' + (location?.name ?? '')}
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

                {locationQuery.loading && !location && <p role="status">Loading location...</p>}
                {locationQuery.error && (
                    <p role="alert" className="text-sm text-destructive">
                        Unable to load this location: {locationQuery.error.message}
                    </p>
                )}
                {locationMissing && (
                    <div role="alert" className="space-y-2 text-sm text-destructive">
                        <p>This location is missing or you do not have permission to view it.</p>
                        <Link href="/locations" className="text-primary underline">Return to locations</Link>
                    </div>
                )}

                {location && (
                    <>
                        <Card>
                            <CardHeader>
                                <CardTitle>{location.name || 'Unnamed location'}</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                                    <DetailField label="URI"
                                                 className="font-mono text-xl">{`${new URL(env.appShortUrl).host}/loc/${encodeURIComponent(location.id)}`}</DetailField>
                                    <DetailField label="Status">
                                        {location.status ? (
                                            <StatusBadge
                                                status={location.status}
                                                label={getLocationStatusLabel(location.status)}
                                            />
                                        ) : '—'}
                                    </DetailField>
                                    <DetailField label="Slug" className="font-mono">{location.slug || '—'}</DetailField>
                                    <DetailField label="Type">{getLocationTypeLabel(location.type) || '—'}</DetailField>
                                    <DetailField label="Parent">
                                        {location.location ? (
                                            <Link
                                                href={`/location/${encodeURIComponent(location.location.id)}`}
                                                className="text-primary underline-offset-4 hover:underline"
                                            >
                                                {location.location.name || 'Unnamed parent'}
                                            </Link>
                                        ) : '—'}
                                    </DetailField>
                                    <DetailField label="Description" className="sm:col-span-2">
                                        {location.description || '—'}
                                    </DetailField>
                                    <DetailField label="Geography" className="sm:col-span-2">
                                        {location.geo == null ? (
                                            '—'
                                        ) : (
                                            <pre
                                                className="overflow-x-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">
                                                {JSON.stringify(location.geo, null, 2) ?? String(location.geo)}
                                            </pre>
                                        )}
                                    </DetailField>
                                </dl>
                            </CardContent>
                        </Card>

                        {showChildrenSection && <section aria-labelledby="contains-heading" className="space-y-3">
                            <div>
                                <h2 id="contains-heading" className="text-lg font-semibold">Contains...</h2>
                                <p className="text-sm text-muted-foreground">
                                    Locations belonging to {location.name || 'this location'}.
                                </p>
                            </div>
                            {childrenQuery.error ? (
                                <p role="alert" className="text-sm text-destructive">
                                    Unable to load contained locations: {childrenQuery.error.message}
                                </p>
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
                                <p role="alert" className="text-sm text-destructive">
                                    Unable to load contained products: {productsQuery.error.message}
                                </p>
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
                    </>
                )}
            </main>
        </>
    );
}

function LocationPageActions({location}: {
    location: NonNullable<LocationParentQueryResult['archive_location_by_id']>;
}) {
    const [parentDialogOpen, setParentDialogOpen] = React.useState(false);
    const [previewOpen, setPreviewOpen] = React.useState(false);
    const {isConnected, printLabel} = usePrinter();

    const handleQuickPrint = async () => {
        if (!isConnected) {
            toast.add({type: 'error', description: 'Printer is not connected. Please connect via printer settings.'});
            return;
        }
        try {
            const ok = await printLabel(location, locationLabelTemplate, {labelSize: 'small_47x20', copies: 1});
            if (ok) {
                toast.add({
                    type: 'success',
                    description: `Printed label for ${locationLabelTemplate.displayName(location)}`,
                });
            } else {
                toast.add({type: 'error', description: 'Print job failed.'});
            }
        } catch {
            toast.add({type: 'error', description: 'An error occurred while printing.'});
        }
    };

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
                            onClick={() => navigator.clipboard.writeText(location_slug + encodeURIComponent(location.id))}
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
                locationName={location.name?.trim() || `Unnamed location (${location.id})`}
                canRemoveParent={Boolean(location.location)}
                open={parentDialogOpen}
                onOpenChange={setParentDialogOpen}
            />
        </>
    );
}

function LocationSectionSkeleton({label, columnCount}: { label: string; columnCount: number }) {
    const gridTemplateColumns = `repeat(${Math.max(columnCount, 1)}, minmax(0, 1fr))`;

    return (
        <div role="status" aria-label={label} className="overflow-hidden rounded-none border">
            <div aria-hidden="true">
                <div className="grid gap-3 border-b p-3" style={{gridTemplateColumns}}>
                    {Array.from({length: columnCount}, (_, index) => (
                        <Skeleton key={`header-${index}`} className="h-4 w-3/4 rounded-none"/>
                    ))}
                </div>
                {Array.from({length: 4}, (_, rowIndex) => (
                    <div key={`row-${rowIndex}`} className="grid gap-3 border-b p-3 last:border-b-0"
                         style={{gridTemplateColumns}}>
                        {Array.from({length: columnCount}, (_, columnIndex) => (
                            <Skeleton key={`cell-${columnIndex}`} className="h-5 w-full rounded-none"/>
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
}

function DetailField({
                         label,
                         className,
                         children,
                     }: {
    label: string;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <div className={className}>
            <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
            <dd className="mt-1 break-words">{children}</dd>
        </div>
    );
}