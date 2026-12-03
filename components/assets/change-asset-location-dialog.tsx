'use client';

import React, {useRef, useState} from 'react';
import {useApolloClient, useMutation} from '@apollo/client/react';
import {Button} from '@/components/ui/button';
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,} from '@/components/ui/dialog';
import {Field, FieldDescription, FieldError, FieldGroup, FieldLabel} from '@/components/ui/field';
import {Input} from '@/components/ui/input';
import {toast} from '@/components/ui/toast';
import {CHANGE_ASSET_LOCATION, CHANGE_ASSET_LOCATIONS} from '@/app/assets/change-asset-location';
import {lookupLocationById} from '@/app/locations/location-queries';
import {invalidateAssetCache} from '@/lib/apollo/asset-cache';
import {location_slug} from '@/lib/location-slug';
import {LocationUriPathError, parseLocationLink} from '@/lib/validations/location-link';
import {getActionableError} from '@/lib/product-location-errors';
import {HugeiconsIcon} from '@hugeicons/react';
import {ArrowDown02Icon, Loading03Icon, Location08Icon} from '@hugeicons/core-free-icons';
import {Tooltip, TooltipContent, TooltipTrigger} from "@/components/ui/tooltip";

type ChangeAssetLocationDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onLocationChanged?: (location: { id: string; name: string | null }) => void;
} & (
    | { assetId: string; currentLocation: { id: string; name: string | null } | null; assetIds?: never }
    | { assetIds: string[]; assetId?: never; currentLocation?: never }
    );

export function ChangeAssetLocationDialog({
                                              assetId,
                                              assetIds,
                                              currentLocation,
                                              open,
                                              onOpenChange,
                                              onLocationChanged,
                                          }: ChangeAssetLocationDialogProps) {
    const client = useApolloClient();
    const [changeAssetLocation] = useMutation(CHANGE_ASSET_LOCATION);
    const [changeAssetLocations] = useMutation(CHANGE_ASSET_LOCATIONS);
    const [locationLink, setLocationLink] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const submissionInProgress = useRef(false);
    const isBatch = assetIds !== undefined;
    const inputId = `change-asset-location-${assetId ?? 'batch'}`;
    const currentLocationInputId = `${inputId}-current`;
    const descriptionId = `${inputId}-description`;
    const errorId = `${inputId}-error`;
    const currentLocationName = currentLocation?.name?.trim()
        || (currentLocation ? `Unnamed location (${currentLocation.id})` : 'No current location');

    const resetForm = () => {
        setLocationLink('');
        setError(null);
    };

    const handleOpenChange = (nextOpen: boolean) => {
        if (!nextOpen && submissionInProgress.current) return;
        if (!nextOpen) resetForm();
        onOpenChange(nextOpen);
    };

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (submissionInProgress.current) return;

        let locationId: string;
        try {
            locationId = parseLocationLink(locationLink, location_slug);
        } catch (validationError: unknown) {
            if (validationError instanceof LocationUriPathError) {
                setLocationLink('');
                setError(validationError.message);
                inputRef.current?.focus();
                return;
            }
            setError(validationError instanceof Error ? validationError.message : 'Enter a valid location ID or link.');
            return;
        }

        submissionInProgress.current = true;
        setPending(true);
        setError(null);

        let action: 'lookup' | 'update' = 'lookup';
        try {
            const location = await lookupLocationById(client, locationId);
            if (!location) {
                setError('No accessible location was found for this ID. Check the link and try again.');
                return;
            }

            action = 'update';
            if (assetIds) {
                if (assetIds.length === 0) {
                    setError('Select at least one asset to update.');
                    return;
                }
                const result = await changeAssetLocations({
                    variables: {ids: assetIds, data: {location: {id: location.id}}},
                });
                const updatedIds = new Set(result.data?.update_asset_items?.map((asset) => asset.id) ?? []);
                const updatedCount = assetIds.filter((id) => updatedIds.has(id)).length;
                if (updatedCount !== assetIds.length) {
                    const refreshed = await invalidateAssetCache(client, assetIds);
                    setError(`${updatedCount} of ${assetIds.length} assets were confirmed updated. Check your access and try again.${refreshed ? '' : ' Reload the Assets list to see the latest locations.'}`);
                    return;
                }
            } else {
                const result = await changeAssetLocation({
                    variables: {
                        id: assetId,
                        data: {location: {id: location.id}},
                    },
                });
                if (!result.data?.update_asset_item) {
                    setError('The asset was not updated. Check your access and try again.');
                    return;
                }
            }

            onLocationChanged?.({id: location.id, name: location.name});
            const refreshed = await invalidateAssetCache(client, assetIds ?? assetId);
            if (refreshed) {
                toast.add({
                    type: 'success',
                    description: `${isBatch ? `${assetIds.length} asset locations` : 'Asset location'} updated to ${location.name || 'the selected location'}.`,
                });
            } else {
                toast.add({
                    type: 'warning',
                    description: 'Asset location was updated, but the Assets list could not be refreshed. Reload the page to see the latest location.',
                });
            }
            resetForm();
            onOpenChange(false);
        } catch (submitError: unknown) {
            setError(getActionableError(submitError, action, 'asset'));
        } finally {
            submissionInProgress.current = false;
            setPending(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent showCloseButton={!pending}>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-primary">
                        <HugeiconsIcon icon={Location08Icon}
                                       className="size-5"/>
                        {isBatch ? 'Set Asset Locations' : 'Change Asset Location'}
                    </DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit}>
                    <FieldGroup className="gap-2">
                        {!isBatch && (
                            <>
                                <Field>
                                    <FieldLabel htmlFor={currentLocationInputId}>Current Location</FieldLabel>
                                    <Input
                                        id={currentLocationInputId}
                                        value={currentLocationName}
                                        readOnly
                                        disabled
                                    />
                                </Field>
                                <HugeiconsIcon aria-hidden="true" className="mx-auto text-xl text-muted-foreground"
                                               icon={ArrowDown02Icon}/>
                            </>
                        )}
                        <Field data-invalid={Boolean(error)} data-disabled={pending}>
                            <FieldLabel htmlFor={inputId}>New Location</FieldLabel>
                            <Tooltip>
                                <TooltipTrigger>
                                    <Input
                                        ref={inputRef}
                                        id={inputId}
                                        value={locationLink}
                                        onChange={(event) => {
                                            setLocationLink(event.target.value);
                                            setError(null);
                                        }}
                                        placeholder="/loc/ URI or Location ID"
                                        disabled={pending}
                                        aria-invalid={Boolean(error)}
                                        aria-describedby={error ? `${descriptionId} ${errorId}` : descriptionId}
                                        autoFocus
                                    />
                                </TooltipTrigger>
                                <TooltipContent side="left">
                                    <p>Tip: You can use a barcode scanner here!</p>
                                </TooltipContent>
                            </Tooltip>
                            <FieldDescription id={descriptionId}>
                                Accepts either {location_slug}[ID] or a numeric Location ID.
                            </FieldDescription>
                            {error && <FieldError id={errorId} role="alert">{error}</FieldError>}
                        </Field>
                    </FieldGroup>
                    <DialogFooter className="mt-6">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleOpenChange(false)}
                            disabled={pending}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" disabled={pending}>
                            {pending &&
                                <HugeiconsIcon icon={Loading03Icon} data-icon="inline-start" className="animate-spin"/>}
                            {pending ? 'Saving...' : isBatch ? 'Set location' : 'Change location'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}