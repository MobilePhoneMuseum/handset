'use client';

import React, {useEffect, useRef, useState} from 'react';
import {useApolloClient, useMutation} from '@apollo/client/react';
import PageHeadbar from '@/components/page-headbar';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {Field, FieldError, FieldLabel} from '@/components/ui/field';
import {Input} from '@/components/ui/input';
import {toast} from '@/components/ui/toast';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import {getProductTitle, ProductSummaryCard} from '@/components/products/product-summary-card';
import {ProductActions} from '@/components/products/product-actions';
import {lookupScannedProduct, type ProductLookup, type QuickScanProduct} from '@/app/quick-scan/queries';
import {lookupLocationById} from '@/app/locations/location-queries';
import {CHANGE_PRODUCT_LOCATION} from '@/app/products/change-product-location';
import {invalidateProductCache} from '@/lib/apollo/product-cache';
import {shortUrlHost} from '@/lib/location-slug';
import {getActionableError} from '@/lib/product-location-errors';
import {parseScanCode, ScanCodeError} from '@/lib/scan-code';
import {HugeiconsIcon} from '@hugeicons/react';
import {Cancel01Icon, Loading03Icon, QrCodeScanIcon} from '@hugeicons/core-free-icons';

type NotImplementedKind = 'location' | 'asset';

const notImplementedTitles: Record<NotImplementedKind, string> = {
    location: 'Locations are not yet implemented',
    asset: 'Assets are not yet implemented',
};

type ScanAction = {
    code: string;
    action: string;
    available: boolean;
};

function getScanActions(hasProduct: boolean): ScanAction[] {
    return [
        {
            code: `Product ID or IMEI`,
            action: hasProduct ? 'Look up another product' : 'Look up product',
            available: true,
        },
        {
            code: `Location`,
            action: hasProduct ? 'Move this product here' : 'Open location (not yet implemented)',
            available: hasProduct,
        },
        {code: `Asset`, action: 'Open asset (not yet implemented)', available: false},
    ];
}

function describeLookup(lookup: ProductLookup): string {
    return 'id' in lookup ? `ID ${lookup.id}` : `IMEI/Serial ${lookup.imei}`;
}

export function QuickScan() {
    const client = useApolloClient();
    const [changeProductLocation] = useMutation(CHANGE_PRODUCT_LOCATION);
    const [product, setProduct] = useState<QuickScanProduct | null>(null);
    const [scanValue, setScanValue] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const [notImplemented, setNotImplemented] = useState<NotImplementedKind | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const submissionInProgress = useRef(false);
    const inputId = 'quick-scan-input';
    const descriptionId = `${inputId}-description`;
    const errorId = `${inputId}-error`;

    // The input is disabled while a scan is pending, so hand focus back once it is ready for the next scan.
    useEffect(() => {
        if (!pending && !notImplemented) inputRef.current?.focus();
    }, [pending, notImplemented, product]);

    const findProduct = async (lookup: ProductLookup) => {
        let found: QuickScanProduct | null;
        try {
            found = await lookupScannedProduct(client, lookup);
        } catch {
            setError('Unable to look up this product. Check your connection and try again.');
            return;
        }
        if (!found) {
            setError(`No product was found for ${describeLookup(lookup)}.`);
            return;
        }
        setProduct(found);
    };

    const moveProductToLocation = async (currentProduct: QuickScanProduct, locationId: string) => {
        let action: 'lookup' | 'update' = 'lookup';
        try {
            const location = await lookupLocationById(client, locationId);
            if (!location) {
                setError('No accessible location was found for this ID. Check the label and try again.');
                return;
            }

            action = 'update';
            const result = await changeProductLocation({
                variables: {id: currentProduct.id, data: {location: {id: location.id}}},
            });
            const updated = result.data?.update_product_item;
            if (!updated) {
                setError('The product was not updated. Check your access and try again.');
                return;
            }

            setProduct({...currentProduct, location: updated.location});
            const locationName = updated.location?.name || location.name || 'the selected location';
            const refreshed = await invalidateProductCache(client, currentProduct.id);
            toast.add(refreshed
                ? {type: 'success', description: `${getProductTitle(currentProduct)} moved to ${locationName}.`}
                : {
                    type: 'warning',
                    description: `${getProductTitle(currentProduct)} moved to ${locationName}, but the Products list could not be refreshed. Reload it to see the latest location.`,
                });
        } catch (submitError: unknown) {
            setError(getActionableError(submitError, action));
        }
    };

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (submissionInProgress.current) return;

        let code;
        try {
            code = parseScanCode(scanValue, shortUrlHost);
        } catch (parseError: unknown) {
            setError(parseError instanceof ScanCodeError ? parseError.message : 'That code could not be read.');
            setScanValue('');
            inputRef.current?.focus();
            return;
        }

        setScanValue('');
        setError(null);

        if (code.kind === 'asset' || (code.kind === 'location' && !product)) {
            setNotImplemented(code.kind);
            return;
        }

        submissionInProgress.current = true;
        setPending(true);
        try {
            if (code.kind === 'location') {
                await moveProductToLocation(product!, code.id);
            } else {
                await findProduct(code.kind === 'product' ? {id: code.id} : {imei: code.imei});
            }
        } finally {
            submissionInProgress.current = false;
            setPending(false);
        }
    };

    const handleLocationChanged = (location: { id: string; name: string | null }) => {
        setProduct((current) => current && {
            ...current,
            location: {id: location.id, name: location.name, slug: null, type: null},
        });
    };

    const handleClear = () => {
        setProduct(null);
        setScanValue('');
        setError(null);
    };

    return (
        <>
            <PageHeadbar title="Quick Scan" icon={<HugeiconsIcon icon={QrCodeScanIcon}/>}>
                {product && (
                    <Button type="button" variant="outline" onClick={handleClear} disabled={pending}>
                        <HugeiconsIcon icon={Cancel01Icon} data-icon="inline-start"/>
                        Clear
                    </Button>
                )}
            </PageHeadbar>

            <main className="space-y-6 p-4">
                {product ? (
                    <>
                        <ProductSummaryCard product={product}/>
                        {/* Secondary to the Product card: compact and flat. Light mode tints it; dark mode recesses it below the card colour. */}
                        <Card size="sm"
                              className="bg-muted/50 shadow-none ring-foreground/10 dark:bg-muted/20 dark:ring-foreground/15">
                            <CardHeader>
                                <CardTitle className="text-xs text-muted-foreground">Actions</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <ProductActions product={product} onLocationChanged={handleLocationChanged}/>
                            </CardContent>
                        </Card>
                    </>
                ) : (
                    <p className="text-muted-foreground">
                        Scan a product label or IMEI below to see its details.
                    </p>
                )}
            </main>

            {/* Action bar: sits at the bottom of the window, and stays there when the content scrolls. */}
            <div
                className="sticky bottom-0 z-10 -mx-2 -mb-4 mt-auto border-t bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:-mb-6">
                <form onSubmit={handleSubmit} className="mx-auto w-full max-w-4xl">
                    <Field data-invalid={Boolean(error)} data-disabled={pending}>
                        <FieldLabel htmlFor={inputId}>{product ? 'Scan next' : 'Scan a label or IMEI'}</FieldLabel>
                        <div className="flex gap-2">
                            <Tooltip>
                                <TooltipTrigger className="flex-1">
                                    <Input
                                        ref={inputRef}
                                        id={inputId}
                                        value={scanValue}
                                        onChange={(event) => {
                                            setScanValue(event.target.value);
                                            setError(null);
                                        }}
                                        onFocus={(event) => event.target.select()}
                                        placeholder={`${shortUrlHost}/* or IMEI/Serial`}
                                        className="font-mono"
                                        autoComplete="off"
                                        disabled={pending}
                                        aria-invalid={Boolean(error)}
                                        aria-describedby={error ? `${descriptionId} ${errorId}` : descriptionId}
                                        autoFocus
                                    />
                                </TooltipTrigger>
                                <TooltipContent side="top">
                                    <p>Tip: You can use a barcode scanner here!</p>
                                </TooltipContent>
                            </Tooltip>
                            <Button type="submit" disabled={pending}>
                                {pending &&
                                    <HugeiconsIcon icon={Loading03Icon} data-icon="inline-start"
                                                   className="animate-spin"/>}
                                {pending ? 'Scanning...' : 'Go'}
                            </Button>
                        </div>
                        {error
                            ? <FieldError id={errorId} role="alert">{error}</FieldError>
                            : null}
                        <div id={descriptionId} className="text-xs text-muted-foreground">
                            <p id={`${descriptionId}-heading`} className="font-medium">Scan Actions</p>
                            <ul aria-labelledby={`${descriptionId}-heading`}
                                className="mt-1 flex flex-wrap gap-x-6 gap-y-1">
                                {getScanActions(Boolean(product)).map(({code, action, available}) => (
                                    <li key={code} className={available ? undefined : 'opacity-60'}>
                                        <code className="font-mono text-foreground">{code}</code>
                                        <span aria-hidden="true"> → </span>
                                        <span className="sr-only">: </span>
                                        {action}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </Field>
                </form>
            </div>

            <Dialog open={notImplemented !== null} onOpenChange={(open) => !open && setNotImplemented(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{notImplemented && notImplementedTitles[notImplemented]}</DialogTitle>
                        <DialogDescription>
                            Quick Scan can only look up Products for now. Scan a product label or IMEI instead.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button type="button" onClick={() => setNotImplemented(null)} autoFocus>OK</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
