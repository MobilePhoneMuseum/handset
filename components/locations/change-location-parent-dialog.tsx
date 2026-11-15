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
import {lookupLocationById, resolveLocationAncestorPath} from '@/app/locations/location-queries';
import {UPDATE_LOCATION_PARENT} from '@/app/locations/new/queries';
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
                                               onOpenChange
                                           }: ChangeLocationParentDialogProps) {
    const client = useApolloClient();
    const [changeParent] = useMutation<ChangeLocationParentMutation, ChangeLocationParentMutationVariables>(UPDATE_LOCATION_PARENT);
    const [parentLink, setParentLink] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const submissionInProgress = useRef(false);
    const inputId = `location-parent-${locationId}`;
    const descriptionId = `${inputId}-description`;
    const errorId = `${inputId}-error`;

    const resetForm = () => {
        setParentLink('');
        setError(null);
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
            if (!result.data?.update_archive_location_item) {
                setError('The parent location was not updated. Check your access and try again.');
                return;
            }

            client.cache.evict({id: 'ROOT_QUERY', fieldName: 'archive_location'});
            client.cache.evict({id: 'ROOT_QUERY', fieldName: 'archive_location_aggregated'});
            client.cache.gc();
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
            const parent = await lookupLocationById(client, parentId);
            if (!parent) {
                setError('No accessible location was found for this ID. Check the link and try again.');
                return;
            }

            if (String(parent.id) === String(locationId)) {
                setError('A location cannot be its own parent. Choose a different location.');
                return;
            }

            const ancestorPath = await resolveLocationAncestorPath(parent, (id) => lookupLocationById(client, id));
            if (ancestorPath.error || ancestorPath.missingAncestor || ancestorPath.cycle) {
                setError('Unable to verify the full parent hierarchy. Resolve the inaccessible or cyclic location chain and try again.');
                return;
            }
            if (ancestorPath.locations.some((ancestor) => String(ancestor.id) === String(locationId))) {
                setError('This parent is already inside the location being updated. Choose a different parent to avoid a cycle.');
                return;
            }

            await submitParentUpdate({id: parent.id});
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

        submissionInProgress.current = true;
        setPending(true);
        setError(null);
        try {
            await submitParentUpdate(null);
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
                    <DialogFooter className="mt-4">
                        <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}
                                disabled={pending}>
                            Cancel
                        </Button>
                        {canRemoveParent && (
                            <Button type="button" variant="outline" onClick={handleUnsetParent} disabled={pending}>
                                {pending ? 'Removing...' : 'Unset Parent'}
                            </Button>
                        )}
                        <Button type="submit" disabled={pending}>
                            {pending &&
                                <HugeiconsIcon icon={Loading03Icon} data-icon="inline-start" className="animate-spin"/>}
                            {pending ? 'Saving...' : 'Set Parent'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}