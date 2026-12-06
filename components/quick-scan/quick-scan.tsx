'use client';

import React, {useEffect, useRef, useState} from 'react';
import {useApolloClient, useMutation} from '@apollo/client/react';
import PageHeadbar from '@/components/page-headbar';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {toast} from '@/components/ui/toast';
import {getProductTitle, ProductSummaryCard} from '@/components/products/product-summary-card';
import {ProductActions} from '@/components/products/product-actions';
import {getLocationTitle, LocationSummaryCard} from '@/components/locations/location-summary-card';
import {LocationActions} from '@/components/locations/location-actions';
import {AssetSummaryCard} from '@/components/assets/asset-summary-card';
import {AssetActions} from '@/components/assets/asset-actions';
import {type ScanAction, ScanActionBar} from '@/components/scan/scan-action-bar';
import {lookupScannedProduct, type ProductLookup, type QuickScanProduct} from '@/app/quick-scan/queries';
import {checkLocationParent, type LocationDetails, lookupLocationById} from '@/app/locations/location-queries';
import {type AssetDetails, getAssetTitle, lookupAssetById} from '@/app/assets/queries';
import {CHANGE_ASSET_LOCATION} from '@/app/assets/change-asset-location';
import {UPDATE_LOCATION_PARENT} from '@/app/locations/new/queries';
import {CHANGE_PRODUCT_LOCATION} from '@/app/products/change-product-location';
import {invalidateAssetCache} from '@/lib/apollo/asset-cache';
import {invalidateLocationLists} from '@/lib/apollo/location-cache';
import {invalidateProductCache} from '@/lib/apollo/product-cache';
import {getActionableError, isPermissionError} from '@/lib/product-location-errors';
import type {ScanCode} from '@/lib/scan-code';
import {HugeiconsIcon} from '@hugeicons/react';
import {Cancel01Icon, Loading03Icon, QrCodeScanIcon} from '@hugeicons/core-free-icons';

type ScanView =
    | { kind: 'product'; product: QuickScanProduct }
    | { kind: 'asset'; asset: AssetDetails }
    | { kind: 'location'; location: LocationDetails };

type ScannedLocation = {
    id: string;
    name: string | null;
    slug: string | null;
    type: string | null;
} | null;

/** How to move whatever is shown (a Product or an Asset) into a scanned location. */
type LocationMove = {
    subject: 'product' | 'asset';
    title: string;
    /** Saves the new location, returning what was saved, or null if nothing was updated. */
    update: (locationId: string) => Promise<{ location: ScannedLocation } | null | undefined>;
    /** Refreshes cached lists, returning false if that failed. */
    refresh: () => Promise<boolean>;
    /** Shows the saved location in the view. */
    apply: (location: ScannedLocation) => void;
};

type ParentChange = {
    location: LocationDetails;
    parent: LocationDetails;
    // The scanned location is already the parent, so the prompt only offers to open it.
    alreadyParent: boolean;
};

type UpdateLocationParentMutation = {
    update_archive_location_item: {
        id: string;
        location: { id: string; name: string | null } | null;
    } | null;
};

type UpdateLocationParentMutationVariables = {
    id: string;
    data: { location: { id: string } | null };
};

function getScanActions(view: ScanView['kind'] | null): ScanAction[] {
    switch (view) {
        case 'product':
            return [
                {code: 'Product ID or IMEI', action: 'Look up another product', available: true},
                {code: 'Location', action: 'Move this product here', available: true},
                {code: 'Asset', action: 'Switch to asset', available: true},
            ];
        case 'asset':
            return [
                {code: 'Product ID or IMEI', action: 'Switch to product', available: true},
                {code: 'Location', action: 'Move this asset here', available: true},
                {code: 'Asset', action: 'Look up another asset', available: true},
            ];
        case 'location':
            return [
                {code: 'Product ID or IMEI', action: 'Switch to product', available: true},
                {code: 'Location', action: 'Set as parent of this location', available: true},
                {code: 'Asset', action: 'Switch to asset', available: true},
            ];
        default:
            return [
                {code: 'Product ID or IMEI', action: 'Look up product', available: true},
                {code: 'Location', action: 'Open location', available: true},
                {code: 'Asset', action: 'Look up asset', available: true},
            ];
    }
}

function describeLookup(lookup: ProductLookup): string {
    return 'id' in lookup ? `ID ${lookup.id}` : `IMEI/Serial ${lookup.imei}`;
}

function getLocationLookupError(error: unknown): string {
    return isPermissionError(error)
        ? 'You do not have permission to access that location. Confirm its link or contact an administrator.'
        : 'Unable to look up this location. Check your connection and try again.';
}

export function QuickScan() {
    const client = useApolloClient();
    const [changeProductLocation] = useMutation(CHANGE_PRODUCT_LOCATION);
    const [changeAssetLocation] = useMutation(CHANGE_ASSET_LOCATION);
    const [changeLocationParent] = useMutation<UpdateLocationParentMutation, UpdateLocationParentMutationVariables>(UPDATE_LOCATION_PARENT);
    const [view, setView] = useState<ScanView | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const [parentChange, setParentChange] = useState<ParentChange | null>(null);
    const [parentChangePending, setParentChangePending] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const submissionInProgress = useRef(false);

    // Dialogs take focus from the scan input, so hand it back once they close and it is ready for the next scan.
    useEffect(() => {
        if (!pending && !parentChange) inputRef.current?.focus();
    }, [pending, parentChange, view]);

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
        setView({kind: 'product', product: found});
    };

    const findLocation = async (locationId: string) => {
        let found: LocationDetails | null;
        try {
            found = await lookupLocationById(client, locationId);
        } catch (lookupError: unknown) {
            setError(getLocationLookupError(lookupError));
            return;
        }
        if (!found) {
            setError(`No accessible location was found for ID ${locationId}.`);
            return;
        }
        setView({kind: 'location', location: found});
    };

    const findAsset = async (assetId: string) => {
        let found: AssetDetails | null;
        try {
            found = await lookupAssetById(client, assetId);
        } catch (lookupError: unknown) {
            setError(isPermissionError(lookupError)
                ? 'You do not have permission to access that asset. Confirm its link or contact an administrator.'
                : 'Unable to look up this asset. Check your connection and try again.');
            return;
        }
        if (!found) {
            setError(`No asset was found for ID ${assetId}.`);
            return;
        }
        setView({kind: 'asset', asset: found});
    };

    const moveToScannedLocation = async (locationId: string, move: LocationMove) => {
        let action: 'lookup' | 'update' = 'lookup';
        try {
            const location = await lookupLocationById(client, locationId);
            if (!location) {
                setError('No accessible location was found for this ID. Check the label and try again.');
                return;
            }

            action = 'update';
            const updated = await move.update(location.id);
            if (!updated) {
                setError(`The ${move.subject} was not updated. Check your access and try again.`);
                return;
            }

            move.apply(updated.location);
            const locationName = updated.location?.name || location.name || 'the selected location';
            const refreshed = await move.refresh();
            toast.add(refreshed
                ? {type: 'success', description: `${move.title} moved to ${locationName}.`}
                : {
                    type: 'warning',
                    description: `${move.title} moved to ${locationName}, but the ${move.subject === 'product' ? 'Products' : 'Assets'} list could not be refreshed. Reload it to see the latest location.`,
                });
        } catch (submitError: unknown) {
            setError(getActionableError(submitError, action, move.subject));
        }
    };

    const moveProductToLocation = (currentProduct: QuickScanProduct, locationId: string) => moveToScannedLocation(locationId, {
        subject: 'product',
        title: getProductTitle(currentProduct),
        update: async (id) => (await changeProductLocation({
            variables: {id: currentProduct.id, data: {location: {id}}},
        })).data?.update_product_item,
        refresh: () => invalidateProductCache(client, currentProduct.id),
        apply: (location) => setView({kind: 'product', product: {...currentProduct, location}}),
    });

    const moveAssetToLocation = (currentAsset: AssetDetails, locationId: string) => moveToScannedLocation(locationId, {
        subject: 'asset',
        title: getAssetTitle(currentAsset),
        update: async (id) => (await changeAssetLocation({
            variables: {id: currentAsset.id, data: {location: {id}}},
        })).data?.update_asset_item,
        refresh: () => invalidateAssetCache(client, currentAsset.id),
        apply: (location) => setView({kind: 'asset', asset: {...currentAsset, location}}),
    });

    // Validates the scanned parent, then asks for confirmation before anything is changed.
    const prepareParentChange = async (currentLocation: LocationDetails, parentId: string) => {
        try {
            const check = await checkLocationParent(currentLocation.id, parentId, (id) => lookupLocationById(client, id));
            if (!check.ok) {
                setError(check.error);
                return;
            }
            setParentChange({
                location: currentLocation,
                parent: check.parent,
                alreadyParent: String(currentLocation.location?.id) === String(check.parent.id),
            });
        } catch (lookupError: unknown) {
            setError(getLocationLookupError(lookupError));
        }
    };

    const confirmParentChange = async () => {
        if (!parentChange || parentChange.alreadyParent || parentChangePending) return;
        const {location, parent} = parentChange;

        setParentChangePending(true);
        try {
            const result = await changeLocationParent({
                variables: {id: location.id, data: {location: {id: parent.id}}},
            });
            const updated = result.data?.update_archive_location_item;
            if (!updated) {
                setError('The parent location was not updated. Check your access and try again.');
                return;
            }

            invalidateLocationLists(client);
            setView({kind: 'location', location: {...location, location: updated.location}});
            toast.add({
                type: 'success',
                description: `${getLocationTitle(location)} is now inside ${updated.location?.name || getLocationTitle(parent)}.`,
            });
        } catch (updateError: unknown) {
            setError(isPermissionError(updateError)
                ? 'You do not have permission to change this location parent. Contact an administrator.'
                : 'Unable to update the parent location. Check your connection and try again.');
        } finally {
            setParentChangePending(false);
            setParentChange(null);
        }
    };

    const openScannedParentInstead = () => {
        if (!parentChange || parentChangePending) return;
        setView({kind: 'location', location: parentChange.parent});
        setParentChange(null);
    };

    const handleScan = async (code: ScanCode) => {
        if (submissionInProgress.current) return;

        submissionInProgress.current = true;
        setPending(true);
        try {
            if (code.kind === 'asset') {
                await findAsset(code.id);
            } else if (code.kind !== 'location') {
                await findProduct(code.kind === 'product' ? {id: code.id} : {imei: code.imei});
            } else if (view?.kind === 'product') {
                await moveProductToLocation(view.product, code.id);
            } else if (view?.kind === 'asset') {
                await moveAssetToLocation(view.asset, code.id);
            } else if (view?.kind === 'location') {
                await prepareParentChange(view.location, code.id);
            } else {
                await findLocation(code.id);
            }
        } finally {
            submissionInProgress.current = false;
            setPending(false);
        }
    };

    const handleProductLocationChanged = (location: { id: string; name: string | null }) => {
        setView((current) => current?.kind === 'product'
            ? {
                kind: 'product',
                product: {...current.product, location: {id: location.id, name: location.name, slug: null, type: null}},
            }
            : current);
    };

    const handleAssetLocationChanged = (location: { id: string; name: string | null }) => {
        setView((current) => current?.kind === 'asset'
            ? {
                kind: 'asset',
                asset: {...current.asset, location: {id: location.id, name: location.name, slug: null, type: null}},
            }
            : current);
    };

    const handleLocationParentChanged = (parent: { id: string; name: string | null } | null) => {
        setView((current) => current?.kind === 'location'
            ? {kind: 'location', location: {...current.location, location: parent}}
            : current);
    };

    const handleClear = () => {
        setView(null);
        setError(null);
    };

    return (
        <>
            {view ? (
                <>
                    <PageHeadbar title="Quick Scan" icon={<HugeiconsIcon icon={QrCodeScanIcon}/>}>
                        <Button type="button" variant="outline" onClick={handleClear} disabled={pending}>
                            <HugeiconsIcon icon={Cancel01Icon} data-icon="inline-start"/>
                            Clear
                        </Button>
                    </PageHeadbar>

                    <main className="space-y-6 p-4">
                        {view.kind === 'product' && (
                            <>
                                <ProductSummaryCard product={view.product}/>
                                <ActionsCard>
                                    <ProductActions product={view.product}
                                                    onLocationChanged={handleProductLocationChanged}/>
                                </ActionsCard>
                            </>
                        )}
                        {view.kind === 'asset' && (
                            <>
                                <AssetSummaryCard asset={view.asset}/>
                                <ActionsCard>
                                    <AssetActions asset={view.asset} onLocationChanged={handleAssetLocationChanged}/>
                                </ActionsCard>
                            </>
                        )}
                        {view.kind === 'location' && (
                            <>
                                <LocationSummaryCard location={view.location}/>
                                <ActionsCard>
                                    <LocationActions location={view.location}
                                                     onParentChanged={handleLocationParentChanged}/>
                                </ActionsCard>
                            </>
                        )}
                    </main>
                </>
            ) : (
                // Waiting for the first scan: centre the heading and hint in the space above the action bar.
                <main className="flex flex-1 flex-col items-center justify-center p-4 text-center">
                    <PageHeadbar title="Quick Scan" icon={<HugeiconsIcon icon={QrCodeScanIcon}/>}/>
                    <p className="text-muted-foreground">
                        Scan a product, location or asset label, or an IMEI, below to see its details.
                    </p>
                </main>
            )}

            <ScanActionBar
                inputId="quick-scan-input"
                inputRef={inputRef}
                label={view ? 'Scan next' : 'Scan a label or IMEI'}
                actions={getScanActions(view?.kind ?? null)}
                pending={pending}
                // Scans queued behind one that opened a dialog wait for it to be answered.
                paused={parentChange !== null}
                error={error}
                onErrorChange={setError}
                onScan={handleScan}
            />

            <AlertDialog
                open={parentChange !== null}
                onOpenChange={(open) => !open && !parentChangePending && setParentChange(null)}
            >
                <AlertDialogContent className="data-[size=default]:lg:max-w-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {parentChange?.alreadyParent ? 'Already in this location' : 'Change parent location?'}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {parentChange?.alreadyParent && (
                                <>
                                    <strong>{getLocationTitle(parentChange.location)}</strong> is already inside
                                    {' '}<strong>{getLocationTitle(parentChange.parent)}</strong>.
                                </>
                            )}
                            {parentChange && !parentChange.alreadyParent && (
                                <>
                                    Move <strong>{getLocationTitle(parentChange.location)}</strong>
                                    {parentChange.location.location
                                        ? <> from <strong>{getLocationTitle(parentChange.location.location)}</strong></>
                                        : null}
                                    {' '}into <strong>{getLocationTitle(parentChange.parent)}</strong>?
                                </>
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={parentChangePending}>Cancel</AlertDialogCancel>
                        {/* With nothing to change, opening the scanned location becomes the primary action. */}
                        <Button type="button" variant={parentChange?.alreadyParent ? 'default' : 'outline'}
                                onClick={openScannedParentInstead} disabled={parentChangePending}
                                autoFocus={parentChange?.alreadyParent}>
                            {parentChange && `Visit Scanned Location`}
                        </Button>
                        {!parentChange?.alreadyParent && (
                            <AlertDialogAction onClick={confirmParentChange} disabled={parentChangePending} autoFocus>
                                {parentChangePending &&
                                    <HugeiconsIcon icon={Loading03Icon} data-icon="inline-start"
                                                   className="animate-spin"/>}
                                {parentChangePending ? 'Saving...' : 'Change parent'}
                            </AlertDialogAction>
                        )}
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}

// Secondary to the summary card: compact and flat. Light mode tints it; dark mode recesses it below the card colour.
function ActionsCard({children}: { children: React.ReactNode }) {
    return (
        <Card size="sm" className="bg-muted/50 shadow-none ring-foreground/10 dark:bg-muted/20 dark:ring-foreground/15">
            <CardHeader>
                <CardTitle className="text-xs text-muted-foreground">Actions</CardTitle>
            </CardHeader>
            <CardContent>{children}</CardContent>
        </Card>
    );
}
