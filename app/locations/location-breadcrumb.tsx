'use client';

import React from 'react';
import Link from 'next/link';
import {useApolloClient} from '@apollo/client/react';
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import {
    LOCATION_PARENT_QUERY,
    type LocationAncestorPath,
    type LocationParentQueryResult,
    resolveLocationAncestorPath,
} from './location-queries';

type LocationBreadcrumbProps = {
    locationId: string | null;
    location: LocationParentQueryResult['archive_location_by_id'] | undefined;
    loading: boolean;
    onNavigate: () => void;
};

export function LocationBreadcrumb({locationId, location, loading, onNavigate}: LocationBreadcrumbProps) {
    const client = useApolloClient();
    const [resolvedPath, setResolvedPath] = React.useState<{
        locationId: string;
        path: LocationAncestorPath;
    } | null>(null);

    React.useEffect(() => {
        if (!locationId || !location) return;

        let active = true;
        void resolveLocationAncestorPath(location, async (id) => {
            const result = await client.query({
                query: LOCATION_PARENT_QUERY,
                variables: {id},
                fetchPolicy: 'cache-first',
            });
            return result.data?.archive_location_by_id ?? null;
        }).then((path) => {
            if (active) setResolvedPath({locationId, path});
        });

        return () => {
            active = false;
        };
    }, [client, locationId, location]);

    const path = locationId && resolvedPath?.locationId === locationId ? resolvedPath.path : null;
    const currentUnavailable = Boolean(locationId && !loading && !location);
    const ancestryIncomplete = Boolean(path && (path.missingAncestor || path.error || path.cycle));

    return (
        <div className="space-y-1">
            <Breadcrumb>
                <BreadcrumbList>
                    {locationId ? (
                        <>
                            <BreadcrumbItem>
                                <BreadcrumbLink
                                    render={<Link href="/locations" onClick={onNavigate}/>}>Locations</BreadcrumbLink>
                            </BreadcrumbItem>
                            <BreadcrumbSeparator/>
                            {loading || (location && !path) ? (
                                <BreadcrumbItem><BreadcrumbPage>Loading location
                                    path...</BreadcrumbPage></BreadcrumbItem>
                            ) : currentUnavailable ? (
                                <BreadcrumbItem><BreadcrumbPage>Location unavailable</BreadcrumbPage></BreadcrumbItem>
                            ) : path ? (
                                <>
                                    {ancestryIncomplete && (
                                        <>
                                            <BreadcrumbItem><span>Ancestor unavailable</span></BreadcrumbItem>
                                            <BreadcrumbSeparator/>
                                        </>
                                    )}
                                    {path.locations.map((ancestor, index) => {
                                        const isCurrent = index === path.locations.length - 1;
                                        return (
                                            <React.Fragment key={ancestor.id}>
                                                <BreadcrumbItem>
                                                    {isCurrent ? (
                                                        <BreadcrumbPage>{ancestor.name || 'Unnamed location'}</BreadcrumbPage>
                                                    ) : (
                                                        <BreadcrumbLink
                                                            render={
                                                                <Link
                                                                    href={`/location/${encodeURIComponent(ancestor.id)}`}
                                                                    onClick={onNavigate}
                                                                />
                                                            }
                                                        >
                                                            {ancestor.name || 'Unnamed location'}
                                                        </BreadcrumbLink>
                                                    )}
                                                </BreadcrumbItem>
                                                {!isCurrent && <BreadcrumbSeparator/>}
                                            </React.Fragment>
                                        );
                                    })}
                                </>
                            ) : null}
                        </>
                    ) : (
                        <BreadcrumbItem><BreadcrumbPage>Root locations</BreadcrumbPage></BreadcrumbItem>
                    )}
                </BreadcrumbList>
            </Breadcrumb>
            {ancestryIncomplete && (
                <p role="status" className="text-xs text-muted-foreground">
                    Part of this location’s ancestry could not be loaded.
                </p>
            )}
        </div>
    );
}