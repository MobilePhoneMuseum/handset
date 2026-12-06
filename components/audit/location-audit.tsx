'use client';

import React, {useCallback, useEffect, useRef, useState} from 'react';
import Link from 'next/link';
import {useApolloClient, useMutation, useQuery} from '@apollo/client/react';
import PageHeadbar from '@/components/page-headbar';
import {Button} from '@/components/ui/button';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogMedia,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {Empty, EmptyDescription} from '@/components/ui/empty';
import {Field, FieldLabel} from '@/components/ui/field';
import {Item, ItemContent, ItemFooter, ItemGroup, ItemMedia, ItemSeparator, ItemTitle} from '@/components/ui/item';
import {Switch} from '@/components/ui/switch';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {toast} from '@/components/ui/toast';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {getProductTitle} from '@/components/products/product-summary-card';
import {QueryError} from '@/components/query-error';
import {getLocationTitle} from '@/components/locations/location-summary-card';
import {type ScanAction, ScanActionBar} from '@/components/scan/scan-action-bar';
import {
    LOCATION_AUDIT_PRODUCTS_QUERY,
    LOCATION_PARENT_QUERY,
    type LocationDetails,
} from '@/app/locations/location-queries';
import {lookupScannedProduct, type ProductLookup} from '@/app/quick-scan/queries';
import {CHANGE_PRODUCT_LOCATIONS} from '@/app/products/change-product-location';
import {
    addAuditProduct,
    type AuditProduct,
    type AuditRow,
    type AuditStatus,
    findAuditRow,
    initAudit,
    markPresent,
    summariseAudit,
    undoAuditScan,
} from '@/lib/audit';
import {invalidateProductCache} from '@/lib/apollo/product-cache';
import {product_slug} from '@/lib/location-slug';
import {isPermissionError} from '@/lib/product-location-errors';
import type {ScanCode} from '@/lib/scan-code';
import {useNavigationLock} from '@/hooks/use-navigation-lock';
import {useScanFeedback} from '@/hooks/use-scan-feedback';
import {useWidthBelow} from '@/hooks/use-width-below';
import {usePrinter} from '@/hooks/use-printer';
import {useAuditMarkImeiScansEnabled} from '@/hooks/use-local-configuration';
import {productLabelTemplate} from '@/lib/printer/label-templates';
import {HugeiconsIcon} from '@hugeicons/react';
import {
    AddCircleIcon,
    Cancel01Icon,
    CheckmarkCircle02Icon,
    DashedLineCircleIcon,
    GhostIcon,
    Loading03Icon,
    PrinterIcon,
    TaskDone01Icon,
    Undo02Icon,
} from '@hugeicons/core-free-icons';

const scanActions: ScanAction[] = [
    {code: 'Product ID or IMEI', action: 'Mark as present, or add as new', available: true},
    {code: 'Location', action: 'Not accepted', available: false},
    {code: 'Asset', action: 'Not accepted', available: false},
];

const presentStates: Record<AuditStatus, { label: string; icon: typeof CheckmarkCircle02Icon; className: string }> = {
    missing: {label: 'Not Scanned', icon: DashedLineCircleIcon, className: 'text-muted-foreground'},
    present: {label: 'Scanned', icon: CheckmarkCircle02Icon, className: 'text-emerald-600 dark:text-emerald-400'},
    new: {label: 'New', icon: AddCircleIcon, className: 'text-amber-600 dark:text-amber-400'},
};

function getPresentExplanation({product, status}: AuditRow) {
    switch (status) {
        case 'missing':
            return 'Completing the audit without scanning this will mark it as lost.';
        case 'present':
            return '';
        case 'new':
            return `This is currently marked ${product.location ? `as being located in ${getLocationTitle(product.location)}` : 'with no location'}. Completing the audit will move it here.`;
    }
}

const emptyMessage = 'No products are recorded here. Scan any that are present to add them.';

const presentLegend: Record<'missing' | 'new', string> = {
    missing: 'Completing the audit without scanning these will mark them as lost.',
    new: 'Recorded somewhere else, or nowhere. Completing the audit will move them here.',
};

function getLocationHref(locationId: string) {
    return `/location/${encodeURIComponent(locationId)}`;
}

function getModelName(product: AuditProduct) {
    return product.model_id?.display_name || product.model_id?.name || '';
}

/** Loads the location and its products, then starts an audit of them. */
export function LocationAudit({locationId}: { locationId: string }) {
    const locationQuery = useQuery(LOCATION_PARENT_QUERY, {
        variables: {id: locationId},
        fetchPolicy: 'network-only',
    });
    const productsQuery = useQuery(LOCATION_AUDIT_PRODUCTS_QUERY, {
        variables: {id: locationId},
        fetchPolicy: 'network-only',
    });
    const location = locationQuery.data?.archive_location_by_id;
    const products = productsQuery.data?.archive_location_by_id?.contains_products;
    const error = locationQuery.error ?? productsQuery.error;
    const loading = locationQuery.loading || productsQuery.loading;

    // Keep the session through refetches (Apollo reports loading for those too), or the scans would be lost.
    if (location && products) {
        return (
            <AuditSession
                key={location.id}
                location={location}
                products={products.filter((product): product is AuditProduct => product !== null)}
            />
        );
    }

    return (
        <>
            <PageHeadbar title="Audit Location" icon={<HugeiconsIcon icon={TaskDone01Icon}/>}/>
            <main className="space-y-2 p-4">
                {loading && <p role="status">Loading location...</p>}
                {!loading && error && (
                    <QueryError subject="this location" error={error} onRetry={() => Promise.all([
                        locationQuery.refetch(),
                        productsQuery.refetch(),
                    ])}/>
                )}
                {!loading && !error && (
                    <div role="alert" className="space-y-2 text-sm text-destructive">
                        <p>This location is missing or you do not have permission to view it.</p>
                        <Link href="/locations" className="text-primary underline">Return to locations</Link>
                    </div>
                )}
            </main>
        </>
    );
}

function AuditSession({location, products}: { location: LocationDetails; products: AuditProduct[] }) {
    const client = useApolloClient();
    const [changeProductLocations] = useMutation(CHANGE_PRODUCT_LOCATIONS);
    const [rows, setRows] = useState<AuditRow[]>(() => initAudit(products));
    const [lastScannedId, setLastScannedId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [completing, setCompleting] = useState(false);
    const [completeError, setCompleteError] = useState<string | null>(null);
    // An IMEI/Serial with no matching product: the device is set aside rather than added to the audit.
    const [unknownImei, setUnknownImei] = useState<string | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const submissionInProgress = useRef(false);
    const locationHref = getLocationHref(location.id);
    const locationTitle = getLocationTitle(location);
    const lock = useNavigationLock(true, locationHref);
    const printer = usePrinter();
    const markImeiScans = useAuditMarkImeiScansEnabled();
    const feedback = useScanFeedback();
    const [printIds, setPrintIds] = useState<ReadonlySet<string>>(() => new Set());
    const [printing, setPrinting] = useState(false);
    // Read from the rows, in table order, so products undone out of the audit drop out of the batch too.
    const printRows = rows.filter((row) => printIds.has(String(row.product.id)));
    const printDisabled = printing || printer.isPrinting;
    const summary = summariseAudit(rows);
    const expectedCount = products.length;
    // Below @xl the rows become cards, as the table would hide too much to be useful.
    const {ref: listRef, below: [narrow]} = useWidthBelow([576]);

    // Dialogs take focus from the scan input, so hand it back once they close and it is ready for the next scan.
    useEffect(() => {
        if (!pending && !confirmOpen && !unknownImei && !lock.leavePending) inputRef.current?.focus();
    }, [pending, confirmOpen, unknownImei, lock.leavePending, rows, printIds]);

    const scrollToRow = useCallback((row: HTMLElement | null) => {
        row?.scrollIntoView?.({block: 'nearest'});
    }, []);

    const togglePrint = (productId: string, checked: boolean) => {
        setPrintIds((current) => {
            const next = new Set(current);
            if (checked) next.add(productId);
            else next.delete(productId);
            return next;
        });
    };

    const printLabels = async () => {
        if (printDisabled || printRows.length === 0) return;
        if (!printer.isConnected) {
            toast.add({
                type: 'error',
                description: 'Printer is not connected. Please connect via printer settings in the sidebar.',
            });
            return;
        }

        setPrinting(true);
        try {
            const result = await printer.printBatchLabels(printRows.map((row) => row.product), productLabelTemplate);
            if (result.success === 0) {
                toast.add({type: 'error', description: 'Batch printing failed. Please check printer connection.'});
                return;
            }
            toast.add({
                type: result.failed > 0 ? 'warning' : 'success',
                description: `Printed ${result.success} label${result.success === 1 ? '' : 's'}`
                    + (result.failed > 0 ? ` (${result.failed} failed)` : '') + '.',
            });
            // Only clear what was printed: an IMEI scan may have marked another product meanwhile.
            const printedIds = new Set(printRows.map((row) => String(row.product.id)));
            setPrintIds((current) => new Set([...current].filter((id) => !printedIds.has(id))));
        } catch {
            toast.add({type: 'error', description: 'An error occurred during batch printing.'});
        } finally {
            setPrinting(false);
        }
    };

    const undoScan = (row: AuditRow) => {
        setRows(undoAuditScan(rows, row.product.id));
        if (String(row.product.id) === lastScannedId) setLastScannedId(null);
    };

    const fail = (message: string) => {
        setError(message);
        feedback('error');
    };

    // Rows already listed are recorded straight away; anything else is looked up first.
    const recordListed = (row: AuditRow) => {
        setLastScannedId(String(row.product.id));
        if (row.status === 'missing') {
            setRows(markPresent(rows, row.product.id));
            feedback('success');
            return;
        }
        feedback('warning');
        toast.add({type: 'warning', description: `${getProductTitle(row.product)} has already been scanned.`});
    };

    const handleScan = async (code: ScanCode) => {
        if (submissionInProgress.current) return;
        if (code.kind === 'location' || code.kind === 'asset') {
            fail('Only products can be scanned during an audit. Scan a product label or IMEI.');
            return;
        }

        const lookup: ProductLookup = code.kind === 'product' ? {id: code.id} : {imei: code.imei};
        // With the configuration option on, IMEI/Serial scans also mark the product for batch label printing.
        const markForPrinting = (product: AuditProduct) => {
            if (code.kind !== 'imei' || !markImeiScans) return;
            const alreadyMarked = printIds.has(String(product.id));
            togglePrint(String(product.id), true);
            toast.add({
                type: 'info',
                description: alreadyMarked
                    ? `${getProductTitle(product)} is already marked for label printing.`
                    : `${getProductTitle(product)} marked for label printing.`,
            });
        };
        const listed = findAuditRow(rows, lookup);
        if (listed) {
            recordListed(listed);
            markForPrinting(listed.product);
            return;
        }

        submissionInProgress.current = true;
        setPending(true);
        try {
            let found: AuditProduct | null;
            try {
                found = await lookupScannedProduct(client, lookup);
            } catch {
                fail('Unable to look up this product. Check your connection and try again.');
                return;
            }
            if (!found) {
                if ('imei' in lookup) {
                    setUnknownImei(lookup.imei);
                    feedback('warning');
                } else {
                    fail(`No product was found for ID ${lookup.id}.`);
                }
                return;
            }

            // An IMEI scan can still find a listed product, e.g. one whose IMEI was added after the audit began.
            const listedById = findAuditRow(rows, {id: found.id});
            if (listedById) {
                recordListed(listedById);
                markForPrinting(listedById.product);
                return;
            }
            setRows(addAuditProduct(rows, found, location.id));
            setLastScannedId(String(found.id));
            feedback('success');
            markForPrinting(found);
        } finally {
            submissionInProgress.current = false;
            setPending(false);
        }
    };

    const updateLocations = async (ids: string[], locationId: string | null) => {
        if (ids.length === 0) return 0;
        const result = await changeProductLocations({
            variables: {ids, data: {location: locationId ? {id: locationId} : null}},
        });
        const updatedIds = new Set(result.data?.update_product_items?.map((product) => String(product.id)) ?? []);
        return ids.filter((id) => updatedIds.has(String(id))).length;
    };

    const completeAudit = async () => {
        if (completing) return;
        const missingIds = summary.missing.map((row) => row.product.id);
        const newIds = summary.new.map((row) => row.product.id);

        setCompleting(true);
        setCompleteError(null);
        try {
            // Both updates are safe to repeat, so a retry after a partial failure simply runs them again.
            const removed = await updateLocations(missingIds, null);
            const moved = await updateLocations(newIds, location.id);
            const changedIds = [...missingIds, ...newIds];
            const refreshed = changedIds.length === 0 || await invalidateProductCache(client, changedIds);

            if (removed !== missingIds.length || moved !== newIds.length) {
                setCompleteError([
                    removed !== missingIds.length && `${removed} of ${missingIds.length} products were confirmed removed from ${locationTitle}.`,
                    moved !== newIds.length && `${moved} of ${newIds.length} products were confirmed moved here.`,
                    'Check your access and try again.',
                ].filter(Boolean).join(' '));
                return;
            }

            toast.add({
                type: refreshed ? 'success' : 'warning',
                description: `Audit of ${locationTitle} complete: ${missingIds.length} removed, ${newIds.length} moved here, ${summary.present.length} confirmed.`
                    + (refreshed ? '' : ' Reload the Products list to see the latest locations.'),
            });
            setConfirmOpen(false);
            lock.release(locationHref);
        } catch (completeAuditError: unknown) {
            setCompleteError(isPermissionError(completeAuditError)
                ? 'You do not have permission to change these products. Contact an administrator.'
                : 'Unable to save the audit. Check your connection and try again.');
        } finally {
            setCompleting(false);
        }
    };

    const scannedCount = summary.present.length + summary.new.length;

    return (
        <>
            <PageHeadbar
                title={`Audit: ${(location.type ?? 'Location')} - ${location.name ?? ''}`}
                icon={<HugeiconsIcon icon={TaskDone01Icon}/>}
            >
                <div className="flex flex-wrap gap-2">
                    {printRows.length > 0 && (
                        <Button type="button" variant="secondary" onClick={printLabels} disabled={printDisabled}>
                            <HugeiconsIcon icon={printing ? Loading03Icon : PrinterIcon} data-icon="inline-start"
                                           className={printing ? 'animate-spin' : undefined}/>
                            {printing
                                ? 'Printing...'
                                : `Print ${printRows.length} Label${printRows.length === 1 ? '' : 's'}`}
                        </Button>
                    )}
                    <Button type="button" variant="outline" onClick={() => lock.requestLeave(locationHref)}
                            disabled={pending || completing}>
                        <HugeiconsIcon icon={Cancel01Icon} data-icon="inline-start"/>
                        Cancel
                    </Button>
                    <Button type="button" onClick={() => {
                        setCompleteError(null);
                        setConfirmOpen(true);
                    }} disabled={pending || completing}>
                        <HugeiconsIcon icon={CheckmarkCircle02Icon} data-icon="inline-start"/>
                        Complete Audit
                    </Button>
                </div>
            </PageHeadbar>

            <main className="space-y-4 p-4">
                <p role="status" className="text-sm text-muted-foreground">
                    {summary.present.length} of {expectedCount} confirmed present · {summary.new.length} new
                </p>

                {/* Touch screens have no hover, so they get the tooltips' explanations up front. */}
                {rows.length > 0 && (
                    <dl className="hidden gap-x-4 gap-y-1 text-sm text-muted-foreground pointer-coarse:grid sm:grid-cols-[auto_1fr]">
                        {(['missing', 'new'] as const).map((status) => (
                            <div key={status} className="contents">
                                <dt className={`flex items-center gap-1.5 font-medium ${presentStates[status].className}`}>
                                    <HugeiconsIcon icon={presentStates[status].icon} className="size-4"
                                                   aria-hidden="true"/>
                                    {presentStates[status].label}
                                </dt>
                                <dd>{presentLegend[status]}</dd>
                            </div>
                        ))}
                    </dl>
                )}

                <div ref={listRef} className="@container/audit">
                    {narrow ? (
                        rows.length === 0 ? (
                            <Empty className="border">
                                <EmptyDescription>{emptyMessage}</EmptyDescription>
                            </Empty>
                        ) : (
                            // One bordered list with dividers, matching DataTable's narrow layout.
                            <ItemGroup aria-label="Products" className="gap-0 border has-data-[size=sm]:gap-0">
                                {rows.map((row, index) => {
                                    const id = String(row.product.id);
                                    const isLastScanned = id === lastScannedId;
                                    const modelName = getModelName(row.product);
                                    return (
                                        <React.Fragment key={id}>
                                            {index > 0 && <ItemSeparator className="my-0"/>}
                                            <Item role="listitem" size="sm"
                                                  ref={isLastScanned ? scrollToRow : undefined}
                                                  data-status={row.status}
                                                  data-last-scanned={isLastScanned || undefined}
                                                  className={isLastScanned ? 'bg-primary/10' : undefined}>
                                                <ItemMedia className="self-start pt-0.5">
                                                    <PresentIcon row={row}/>
                                                </ItemMedia>
                                                <ItemContent className="min-w-0">
                                                    <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                                                        <ItemTitle className="text-sm normal-case">
                                                            <ProductLink id={id}/>
                                                        </ItemTitle>
                                                        {modelName && <span
                                                            className="min-w-0 truncate text-sm">{modelName}</span>}
                                                    </div>
                                                    <dl className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                                                        <div className="flex min-w-0 gap-1">
                                                            <dt className="text-muted-foreground">IMEI</dt>
                                                            <dd className="font-mono">{row.product.imei || '-'}</dd>
                                                        </div>
                                                        {row.product.description && (
                                                            <div className="min-w-0 basis-full">
                                                                <dt className="sr-only">Description</dt>
                                                                <dd className="line-clamp-2 text-muted-foreground">
                                                                    {row.product.description}
                                                                </dd>
                                                            </div>
                                                        )}
                                                    </dl>
                                                </ItemContent>
                                                <ItemFooter>
                                                    <Field orientation="horizontal" className="w-auto">
                                                        <PrintSwitch id={id} inputId={`audit-print-${id}`}
                                                                     checked={printIds.has(id)}
                                                                     disabled={printDisabled}
                                                                     onCheckedChange={togglePrint}/>
                                                        <FieldLabel htmlFor={`audit-print-${id}`}>Print
                                                            label</FieldLabel>
                                                    </Field>
                                                    <UndoButton row={row} disabled={pending || completing}
                                                                onUndo={undoScan}/>
                                                </ItemFooter>
                                            </Item>
                                        </React.Fragment>
                                    );
                                })}
                            </ItemGroup>
                        )
                    ) : (
                        // Model and description give way first on narrow screens; Print and Undo stay in reach.
                        <div className="overflow-hidden rounded-none border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="text-center">Audit</TableHead>
                                        <TableHead>ID</TableHead>
                                        <TableHead>IMEI</TableHead>
                                        <TableHead className="hidden @2xl/audit:table-cell">Model Name</TableHead>
                                        <TableHead className="hidden @3xl/audit:table-cell">Description</TableHead>
                                        <TableHead className="text-center">Print Labels</TableHead>
                                        <TableHead><span className="sr-only">Undo</span></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {rows.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                                                {emptyMessage}
                                            </TableCell>
                                        </TableRow>
                                    )}
                                    {rows.map((row) => {
                                        const id = String(row.product.id);
                                        const isLastScanned = id === lastScannedId;
                                        return (
                                            <TableRow key={id} ref={isLastScanned ? scrollToRow : undefined}
                                                      data-status={row.status}
                                                      data-last-scanned={isLastScanned || undefined}
                                                      className={isLastScanned ? 'bg-primary/10' : undefined}>
                                                <TableCell className="text-center">
                                                    <PresentIcon row={row}/>
                                                </TableCell>
                                                <TableCell>
                                                    <ProductLink id={id}/>
                                                </TableCell>
                                                <TableCell className="font-mono">{row.product.imei}</TableCell>
                                                <TableCell className="hidden @2xl/audit:table-cell">
                                                    {getModelName(row.product)}
                                                </TableCell>
                                                <TableCell className="hidden @3xl/audit:table-cell">
                                                    <span className="block max-w-60 truncate xl:max-w-125"
                                                          title={row.product.description || undefined}>
                                                        {row.product.description}
                                                    </span>
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    <PrintSwitch id={id} checked={printIds.has(id)}
                                                                 disabled={printDisabled}
                                                                 onCheckedChange={togglePrint}/>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <UndoButton row={row} disabled={pending || completing}
                                                                onUndo={undoScan}/>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </div>
            </main>

            <ScanActionBar
                inputId="audit-scan-input"
                inputRef={inputRef}
                label={scannedCount > 0 ? 'Scan next' : 'Scan a product label or IMEI'}
                actions={scanActions}
                pending={pending}
                // Scans queued behind one that opened a dialog wait for it to be answered.
                paused={confirmOpen || unknownImei !== null || lock.leavePending}
                error={error}
                onErrorChange={(message) => (message ? fail(message) : setError(null))}
                onScan={handleScan}
            />

            <AlertDialog open={confirmOpen} onOpenChange={(open) => !open && !completing && setConfirmOpen(false)}>
                <AlertDialogContent className="data-[size=default]:lg:max-w-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Complete audit of {locationTitle}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            {scannedCount === 0 && expectedCount > 0
                                ? <strong>Nothing has been scanned, so every product will be removed from this
                                    location.</strong>
                                : 'These changes will be saved once you confirm.'}
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <div className="max-h-[50vh] space-y-4 overflow-y-auto text-sm">
                        <AuditSummaryGroup
                            title={`${summary.missing.length} not found → will be removed from this location`}
                            rows={summary.missing}
                        />
                        <AuditSummaryGroup
                            title={`${summary.new.length} new → will be moved here`}
                            rows={summary.new}
                            showFrom
                        />
                        <AuditSummaryGroup
                            title={`${summary.present.length} confirmed present → no change`}
                            rows={summary.present}
                        />
                    </div>

                    {completeError && <p role="alert" className="text-sm text-destructive">{completeError}</p>}

                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={completing}>Keep scanning</AlertDialogCancel>
                        <Button type="button" onClick={completeAudit} disabled={completing} autoFocus>
                            {completing &&
                                <HugeiconsIcon icon={Loading03Icon} data-icon="inline-start" className="animate-spin"/>}
                            {completing ? 'Saving...' : getConfirmLabel(summary.missing.length, summary.new.length)}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={unknownImei !== null} onOpenChange={(open) => !open && setUnknownImei(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        {/* A ghost in the machine: a device the archive has no record of. */}
                        <AlertDialogMedia aria-hidden="true">
                            <HugeiconsIcon icon={GhostIcon}/>
                        </AlertDialogMedia>
                        <AlertDialogTitle>Device not in the archive</AlertDialogTitle>
                        <AlertDialogDescription>
                            No product has the IMEI/Serial <span className="font-mono">{unknownImei}</span>.
                            {' '}Put this device to one side so it can be reconciled or ingested later, then carry on
                            scanning.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel autoFocus>OK, set aside</AlertDialogCancel>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={lock.leavePending} onOpenChange={(open) => !open && lock.stay()}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Leave audit?</AlertDialogTitle>
                        <AlertDialogDescription>
                            {scannedCount > 0
                                ? `Results for ${scannedCount} scanned product${scannedCount === 1 ? '' : 's'} will be discarded, and nothing will be changed.`
                                : 'The audit will be discarded, and nothing will be changed.'}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel autoFocus>Stay</AlertDialogCancel>
                        <Button type="button" variant="destructive" onClick={lock.leave}>Discard &amp; leave</Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}

function PresentIcon({row}: { row: AuditRow }) {
    const state = presentStates[row.status];
    return (
        <Tooltip>
            {/* Not focusable: clicking it must leave focus in the scan input, where the barcode scanner types. */}
            <TooltipTrigger
                render={<span role="img" aria-label={state.label} className={`inline-flex ${state.className}`}/>}>
                <HugeiconsIcon icon={state.icon} className="size-5"/>
            </TooltipTrigger>
            <TooltipContent side="right">
                <p><strong>{state.label}.</strong> {getPresentExplanation(row)}</p>
            </TooltipContent>
        </Tooltip>
    );
}

function ProductLink({id}: { id: string }) {
    return (
        // Opens in a new tab, so checking a product does not leave the audit.
        <Link href={`/product/${encodeURIComponent(id)}`} target="_blank" rel="noopener"
              className="font-medium text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary">
            <span className="hidden font-mono text-xs text-muted-foreground lg:inline">{product_slug}</span>
            <span className="font-mono">{id}</span>
        </Link>
    );
}

function PrintSwitch({id, inputId, checked, disabled, onCheckedChange}: {
    id: string;
    inputId?: string;
    checked: boolean;
    disabled: boolean;
    onCheckedChange: (productId: string, checked: boolean) => void;
}) {
    return (
        <Switch id={inputId} checked={checked} onCheckedChange={(next) => onCheckedChange(id, next)}
                disabled={disabled} aria-label={`Print label for ${id}`}/>
    );
}

function UndoButton({row, disabled, onUndo}: { row: AuditRow; disabled: boolean; onUndo: (row: AuditRow) => void }) {
    const id = String(row.product.id);
    return (
        // Nothing to undo until a product is scanned, so unscanned rows grey it out.
        <Button type="button" variant="ghost" size="xs" className="pointer-coarse:h-10"
                onClick={() => onUndo(row)}
                disabled={row.status === 'missing' || disabled}
                aria-label={`Undo scan of ${id}`}>
            <HugeiconsIcon icon={Undo02Icon} data-icon="inline-start"/>
            Undo
        </Button>
    );
}

function getConfirmLabel(removeCount: number, moveCount: number) {
    const parts = [removeCount > 0 && `Remove ${removeCount}`, moveCount > 0 && `move ${moveCount}`].filter(Boolean);
    if (parts.length === 0) return 'Complete audit';
    const label = parts.join(', ');
    return label.charAt(0).toUpperCase() + label.slice(1);
}

function AuditSummaryGroup({title, rows, showFrom = false}: { title: string; rows: AuditRow[]; showFrom?: boolean }) {
    return (
        <section>
            <h3 className="font-medium">{title}</h3>
            {rows.length > 0 && (
                <ul className="mt-1 space-y-0.5 text-muted-foreground">
                    {rows.map(({product}) => (
                        <li key={product.id}>
                            <span className="font-mono text-foreground">{product.id}</span>
                            {' · '}{getProductTitle(product)}
                            {product.imei && <> · <span className="font-mono">{product.imei}</span></>}
                            {showFrom && (
                                <em>
                                    {' · '}from {product.location ? getLocationTitle(product.location) : 'no location'}
                                </em>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
