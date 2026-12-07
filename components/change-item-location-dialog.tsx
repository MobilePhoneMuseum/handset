'use client';

import React, {useRef, useState} from 'react';
import {useApolloClient} from '@apollo/client/react';
import {Button} from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {Field, FieldDescription, FieldError, FieldGroup, FieldLabel} from '@/components/ui/field';
import {Input} from '@/components/ui/input';
import {toast} from '@/components/ui/toast';
import {lookupLocationById} from '@/app/locations/location-queries';
import {location_slug} from '@/lib/location-slug';
import {LocationUriPathError, parseLocationLink} from '@/lib/validations/location-link';
import {getActionableError} from '@/lib/product-location-errors';
import {HugeiconsIcon} from '@hugeicons/react';
import {ArrowDown02Icon, Loading03Icon, Location08Icon} from '@hugeicons/core-free-icons';

export type LocationSummary = { id: string; name: string | null; slug: string | null; type: string | null };

/** What is being moved, and how to save and refresh it; see ChangeProductLocationDialog and ChangeAssetLocationDialog. */
export type LocationSubject = {
    noun: 'product' | 'asset';
    /** The list page whose rows show the location, e.g. "Products". */
    listName: string;
    /**
     * Saves one item's location, returning false if nothing was updated. Given the whole location, so the cached item
     * can show it straight away while the save is in flight.
     */
    updateOne: (id: string, location: LocationSummary) => Promise<boolean>;
    /** Saves several items' locations, returning the IDs confirmed updated. */
    updateMany: (ids: string[], locationId: string) => Promise<string[]>;
    /** Refreshes cached lists after a change, returning false if that failed. */
    refresh: (ids: string | string[]) => Promise<boolean>;
};

export type ChangeItemLocationDialogProps = {
    subject: LocationSubject;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onLocationChanged?: (location: LocationSummary) => void;
    /** Changes one item, showing where it is now. */
    itemId?: string;
    currentLocation?: { id: string; name: string | null } | null;
    /** Sets the location of several items at once. */
    itemIds?: string[];
};

/** Moves one item, or a batch, to a location given by its link or ID (typed or scanned). */
export function ChangeItemLocationDialog({
                                             subject,
                                             itemId,
                                             itemIds,
                                             currentLocation,
                                             open,
                                             onOpenChange,
                                             onLocationChanged,
                                         }: ChangeItemLocationDialogProps) {
    const client = useApolloClient();
    const {noun, listName} = subject;
    const Noun = noun === 'product' ? 'Product' : 'Asset';
    const [locationLink, setLocationLink] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const submissionInProgress = useRef(false);
    const isBatch = itemIds !== undefined;
    const inputId = `change-${noun}-location-${itemId ?? 'batch'}`;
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
            if (itemIds) {
                if (itemIds.length === 0) {
                    setError(`Select at least one ${noun} to update.`);
                    return;
                }
                const updatedIds = new Set(await subject.updateMany(itemIds, location.id));
                const updatedCount = itemIds.filter((id) => updatedIds.has(id)).length;
                if (updatedCount !== itemIds.length) {
                    const refreshed = await subject.refresh(itemIds);
                    setError(`${updatedCount} of ${itemIds.length} ${noun}s were confirmed updated. Check your access and try again.${refreshed ? '' : ` Reload the ${listName} list to see the latest locations.`}`);
                    return;
                }
            } else if (!itemId || !await subject.updateOne(itemId, {
                id: location.id,
                name: location.name,
                slug: location.slug,
                type: location.type,
            })) {
                setError(`The ${noun} was not updated. Check your access and try again.`);
                return;
            }

            onLocationChanged?.({
                id: location.id,
                name: location.name,
                slug: location.slug,
                type: location.type,
            });
            toast.add({
                type: 'success',
                description: `${isBatch ? `${itemIds.length} ${noun} locations` : `${Noun} location`} updated to ${location.name || 'the selected location'}.`,
            });
            // The save is confirmed, so close now; lists showing the old location refresh behind the scenes.
            void subject.refresh(itemIds ?? itemId ?? []).then((refreshed) => {
                if (refreshed) return;
                toast.add({
                    type: 'warning',
                    description: `The ${listName} list could not be refreshed. Reload the page to see the latest location.`,
                });
            });
            resetForm();
            onOpenChange(false);
        } catch (submitError: unknown) {
            setError(getActionableError(submitError, action, noun));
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
                        {isBatch ? `Set ${Noun} Locations` : `Change ${Noun} Location`}
                    </DialogTitle>
                    <DialogDescription>
                        {isBatch
                            ? `Moves the ${itemIds.length} selected ${noun}${itemIds.length === 1 ? '' : 's'} to the location you scan or enter.`
                            : `Moves this ${noun} to the location you scan or enter.`}
                    </DialogDescription>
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
                            <FieldDescription id={descriptionId}>
                                Accepts either {location_slug}[ID] or a numeric Location ID. Tip: You can use a
                                barcode scanner here!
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