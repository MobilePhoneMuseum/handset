'use client';

import * as React from 'react';
import {useApolloClient, useQuery} from '@apollo/client/react';
import {HugeiconsIcon} from '@hugeicons/react';
import {Location08Icon} from '@hugeicons/core-free-icons';
import {EntityCombobox} from '@/components/entity-combobox';
import {type LocationSelectItem, lookupLocationById, SEARCH_LOCATIONS} from '@/app/locations/location-queries';
import {location_slug} from '@/lib/location-slug';
import {parseLocationLink} from '@/lib/validations/location-link';

interface LocationSelectProps {
    selectedLocation: LocationSelectItem | null;
    onChange: (location: LocationSelectItem | null) => void;
    disabled?: boolean;
    error?: string;
}

export function getLocationTitle(location: Pick<LocationSelectItem, 'id' | 'name'>): string {
    return location.name?.trim() || `Location ${location.id}`;
}

function useLocationSearch(term: string, isOpen: boolean) {
    const {data, loading} = useQuery(SEARCH_LOCATIONS, {
        variables: {search: term || undefined, limit: 20},
        skip: !isOpen && !term,
    });
    return {items: loading ? [] : (data?.archive_location ?? []) as LocationSelectItem[], loading};
}

/**
 * Searches Locations by name so one can be picked without scanning. A scanned or pasted location link
 * (or numeric ID) followed by Enter selects that location directly.
 */
export function LocationSelect({selectedLocation, onChange, disabled = false, error}: LocationSelectProps) {
    const client = useApolloClient();

    const resolveTerm = async (term: string): Promise<LocationSelectItem | null> => {
        // Anything that isn't an ID or a link is a name search, which the dropdown already shows.
        if (!/^\d+$/.test(term) && !/[\/\\]/.test(term)) return null;

        const id = parseLocationLink(term, location_slug);
        const location = await lookupLocationById(client, id);
        if (!location) throw new Error('No accessible location was found for this ID. Check the link and try again.');
        return location;
    };

    return (
        <EntityCombobox
            selected={selectedLocation}
            onChange={onChange}
            useSearch={useLocationSearch}
            getId={(location) => location.id}
            getLabel={getLocationTitle}
            renderSelected={(location) => (
                <>
                    <span className="wrap-anywhere font-medium text-foreground">{getLocationTitle(location)}</span>
                    <p className="wrap-anywhere text-xs text-muted-foreground font-mono">
                        {location_slug}{location.id}
                        {location.location?.name ? ` · in ${location.location.name}` : ''}
                    </p>
                </>
            )}
            renderItem={(location) => (
                <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                        <HugeiconsIcon icon={Location08Icon} className="shrink-0 text-muted-foreground"/>
                        <span className="min-w-0 font-medium">{getLocationTitle(location)}</span>
                    </span>
                    <span className="min-w-0 wrap-anywhere text-right text-xs text-muted-foreground">
                        {location.location?.name ? `in ${location.location.name} · ` : ''}
                        <span className="font-mono">#{location.id}</span>
                    </span>
                </div>
            )}
            placeholder="Search by name, or scan a location..."
            searchLabel="Search locations"
            noun="locations"
            removeLabel="Remove"
            resolveTerm={resolveTerm}
            disabled={disabled}
            error={error}
        />
    );
}
