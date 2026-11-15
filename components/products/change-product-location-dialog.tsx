'use client';

import React, {useRef, useState} from 'react';
import {useApolloClient, useMutation} from '@apollo/client/react';
import {Button} from '@/components/ui/button';
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,} from '@/components/ui/dialog';
import {Field, FieldDescription, FieldError, FieldGroup, FieldLabel} from '@/components/ui/field';
import {Input} from '@/components/ui/input';
import {toast} from '@/components/ui/toast';
import {CHANGE_PRODUCT_LOCATION, CHANGE_PRODUCT_LOCATIONS} from '@/app/products/change-product-location';
import {lookupLocationById} from '@/app/locations/location-queries';
import {invalidateProductCache} from '@/lib/apollo/product-cache';
import {location_slug} from '@/lib/location-slug';
import {LocationUriPathError, parseLocationLink} from '@/lib/validations/location-link';
import {HugeiconsIcon} from '@hugeicons/react';
import {ArrowDown02Icon, Loading03Icon, Location08Icon} from '@hugeicons/core-free-icons';
import {Tooltip, TooltipContent, TooltipTrigger} from "@/components/ui/tooltip";

type ChangeProductLocationDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onLocationChanged?: (location: { id: string; name: string | null }) => void;
} & (
    | { productId: string; currentLocation: { id: string; name: string | null } | null; productIds?: never }
    | { productIds: string[]; productId?: never; currentLocation?: never }
    );

function getActionableError(error: unknown, action: 'lookup' | 'update'): string {
    const message = error instanceof Error ? error.message : '';
    if (/forbidden|unauthorized|permission|access denied|\b401\b|\b403\b/i.test(message)) {
        return action === 'lookup'
            ? 'You do not have permission to access that location. Confirm its link or contact an administrator.'
            : 'You do not have permission to change this product location. Contact an administrator.';
    }

    return action === 'lookup'
        ? 'Unable to verify this location. Check your connection and try again.'
        : 'Unable to update this product location. Check your connection and try again.';
}

export function ChangeProductLocationDialog({
                                                productId,
                                                productIds,
                                                currentLocation,
                                                open,
                                                onOpenChange,
                                                onLocationChanged,
                                            }: ChangeProductLocationDialogProps) {
    const client = useApolloClient();
    const [changeProductLocation] = useMutation(CHANGE_PRODUCT_LOCATION);
    const [changeProductLocations] = useMutation(CHANGE_PRODUCT_LOCATIONS);
    const [locationLink, setLocationLink] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const submissionInProgress = useRef(false);
    const isBatch = productIds !== undefined;
    const inputId = `change-product-location-${productId ?? 'batch'}`;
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
            if (productIds) {
                if (productIds.length === 0) {
                    setError('Select at least one product to update.');
                    return;
                }
                const result = await changeProductLocations({
                    variables: {ids: productIds, data: {location: {id: location.id}}},
                });
                const updatedIds = new Set(result.data?.update_product_items?.map((product) => product.id) ?? []);
                const updatedCount = productIds.filter((id) => updatedIds.has(id)).length;
                if (updatedCount !== productIds.length) {
                    const refreshed = await invalidateProductCache(client, productIds);
                    setError(`${updatedCount} of ${productIds.length} products were confirmed updated. Check your access and try again.${refreshed ? '' : ' Reload the Products list to see the latest locations.'}`);
                    return;
                }
            } else {
                const result = await changeProductLocation({
                    variables: {
                        id: productId,
                        data: {location: {id: location.id}},
                    },
                });
                if (!result.data?.update_product_item) {
                    setError('The product was not updated. Check your access and try again.');
                    return;
                }
            }

            onLocationChanged?.({id: location.id, name: location.name});
            const refreshed = await invalidateProductCache(client, productIds ?? productId);
            if (refreshed) {
                toast.add({
                    type: 'success',
                    description: `${isBatch ? `${productIds.length} product locations` : 'Product location'} updated to ${location.name || 'the selected location'}.`,
                });
            } else {
                toast.add({
                    type: 'warning',
                    description: 'Product location was updated, but the Products list could not be refreshed. Reload the page to see the latest location.',
                });
            }
            resetForm();
            onOpenChange(false);
        } catch (submitError: unknown) {
            setError(getActionableError(submitError, action));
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
                        {isBatch ? 'Set Product Locations' : 'Change Product Location'}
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