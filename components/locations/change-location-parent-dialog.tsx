'use client';

import React, {useRef, useState} from 'react';
import {useApolloClient, useMutation} from '@apollo/client/react';
import type {Update_Archive_Location_Input} from '@/types/gql/graphql';
import {Button} from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog';
import {Field, FieldDescription, FieldError, FieldGroup, FieldLabel} from '@/components/ui/field';
import {Input} from '@/components/ui/input';
import {checkLocationParent, lookupLocationById} from '@/app/locations/location-queries';
import {UPDATE_LOCATION_PARENT} from '@/app/locations/new/queries';
import {invalidateLocationLists} from '@/lib/apollo/location-cache';
import {location_slug} from '@/lib/location-slug';
import {LocationUriPathError, parseLocationLink} from '@/lib/validations/location-link';
import {HugeiconsIcon} from '@hugeicons/react';
import {LandPlotIcon, Loading03Icon} from '@hugeicons/core-free-icons';

type ChangeLocationParentDialogProps = {
    locationId: string;
    locationName: string;
    canRemoveParent?: boolean;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onParentChanged?: (parent: { id: string; name: string | null } | null) => void;
};

type ChangeLocationParentMutation = {
    update_archive_location_item: {
        id: string;
        location: { id: string; name: string | null } | null;
    } | null;
};

type ChangeLocationParentMutationVariables = {
    id: string;
    data: Update_Archive_Location_Input;
};

export function ChangeLocationParentDialog({
                                               locationId,
                                               locationName,
                                               canRemoveParent = false,
                                               open,
                                               onOpenChange,
                                               onParentChanged,
                                           }: ChangeLocationParentDialogProps) {
    const client = useApolloClient();
    const [changeParent] = useMutation<ChangeLocationParentMutation, ChangeLocationParentMutationVariables>(UPDATE_LOCATION_PARENT);
    const [parentLink, setParentLink] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    // Unsetting takes a second click to confirm, as it moves the location out of its parent with no new one.
    const [confirmingUnset, setConfirmingUnset] = useState(false);
    const [unsetting, setUnsetting] = useState(false);
    const submissionInProgress = useRef(false);
    const inputId = `location-parent-${locationId}`;
    const descriptionId = `${inputId}-description`;
    const errorId = `${inputId}-error`;

    const resetForm = () => {
        setParentLink('');
        setError(null);
        setConfirmingUnset(false);
    };

    const handleOpenChange = (nextOpen: boolean) => {
        if (!nextOpen && submissionInProgress.current) return;
        if (!nextOpen) resetForm();
        onOpenChange(nextOpen);
    };

    const submitParentUpdate = async (location: Update_Archive_Location_Input['location']) => {
        try {
            const result = await changeParent({
                variables: {id: locationId, data: {location}},
            });
            const updated = result.data?.update_archive_location_item;
            if (!updated) {
                setError('The parent location was not updated. Check your access and try again.');
                return;
            }

            invalidateLocationLists(client);
            onParentChanged?.(updated.location);
            resetForm();
            onOpenChange(false);
        } catch (submitError: unknown) {
            const message = submitError instanceof Error ? submitError.message : '';
            setError(/forbidden|unauthorized|permission|access denied|\b401\b|\b403\b/i.test(message)
                ? 'You do not have permission to change this location parent. Contact an administrator.'
                : 'Unable to update the parent location. Check your connection and try again.');
        }
    };

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (submissionInProgress.current) return;

        let parentId: string;
        try {
            parentId = parseLocationLink(parentLink, location_slug);
        } catch (validationError: unknown) {
            if (validationError instanceof LocationUriPathError) {
                setError(validationError.message);
                return;
            }
            setError(validationError instanceof Error ? validationError.message : 'Enter a valid location ID or link.');
            return;
        }

        submissionInProgress.current = true;
        setPending(true);
        setError(null);

        try {
            const check = await checkLocationParent(locationId, parentId, (id) => lookupLocationById(client, id));
            if (!check.ok) {
                setError(check.error);
                return;
            }

            await submitParentUpdate({id: check.parent.id});
        } catch (submitError: unknown) {
            const message = submitError instanceof Error ? submitError.message : '';
            setError(/forbidden|unauthorized|permission|access denied|\b401\b|\b403\b/i.test(message)
                ? 'You do not have permission to access that location. Confirm its link or contact an administrator.'
                : 'Unable to verify this parent location. Check your connection and try again.');
        } finally {
            submissionInProgress.current = false;
            setPending(false);
        }
    };

    const handleUnsetParent = async () => {
        if (!canRemoveParent || submissionInProgress.current) return;
        if (!confirmingUnset) {
            setConfirmingUnset(true);
            return;
        }

        submissionInProgress.current = true;
        setPending(true);
        setUnsetting(true);
        setError(null);
        try {
            await submitParentUpdate(null);
        } finally {
            submissionInProgress.current = false;
            setPending(false);
            setUnsetting(false);
            setConfirmingUnset(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent showCloseButton={!pending}>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-primary">
                        <HugeiconsIcon icon={LandPlotIcon} className="size-5"/>
                        Set Parent Location
                    </DialogTitle>
                    <DialogDescription>
                        Choose a parent for {locationName}. The location hierarchy will be checked to prevent cycles.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit}>
                    <FieldGroup className="gap-2">
                        <Field data-invalid={Boolean(error)} data-disabled={pending}>
                            <FieldLabel htmlFor={inputId}>Parent Location</FieldLabel>
                            <Input
                                id={inputId}
                                value={parentLink}
                                onChange={(event) => {
                                    setParentLink(event.target.value);
                                    setError(null);
                                    setConfirmingUnset(false);
                                }}
                                placeholder="/loc/ URI or Location ID"
                                disabled={pending}
                                aria-invalid={Boolean(error)}
                                aria-describedby={error ? `${descriptionId} ${errorId}` : descriptionId}
                                autoFocus
                            />
                            <FieldDescription id={descriptionId}>
                                Accepts either {location_slug}[ID] or a numeric Location ID.
                            </FieldDescription>
                            {error && <FieldError id={errorId} role="alert">{error}</FieldError>}
                        </Field>
                    </FieldGroup>
                    <DialogFooter className="mt-4 sm:flex-wrap">
                        <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}
                                disabled={pending}>
                            Cancel
                        </Button>
                        {canRemoveParent && (
                            <Button type="button" variant={confirmingUnset ? 'destructive' : 'outline'}
                                    onClick={handleUnsetParent} disabled={pending}
                                    aria-describedby={confirmingUnset ? `${inputId}-unset-warning` : undefined}>
                                {unsetting &&
                                    <HugeiconsIcon icon={Loading03Icon} data-icon="inline-start"
                                                   className="animate-spin"/>}
                                {unsetting ? 'Removing...' : confirmingUnset ? 'Confirm Unset Parent' : 'Unset Parent'}
                            </Button>
                        )}
                        <Button type="submit" disabled={pending}>
                            {pending && !unsetting &&
                                <HugeiconsIcon icon={Loading03Icon} data-icon="inline-start" className="animate-spin"/>}
                            {pending && !unsetting ? 'Saving...' : 'Set Parent'}
                        </Button>
                        {confirmingUnset && !unsetting && (
                            <p id={`${inputId}-unset-warning`} role="alert"
                               className="basis-full text-sm text-destructive sm:order-first">
                                {locationName} will no longer be inside any location. Click Confirm Unset Parent to
                                go ahead.
                            </p>
                        )}
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}