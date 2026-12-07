import React from 'react';
import Link from 'next/link';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {DetailField} from '@/components/detail-field';
import {StatusBadge} from '@/components/status-badge';
import {getLocationStatusLabel} from '@/app/locations/location-status';
import type {LocationDetails} from '@/app/locations/location-queries';
import {getLocationTypeLabel} from '@/lib/location-type';
import {location_slug} from '@/lib/location-slug';
import {linkClassName} from '@/lib/link-style';
import {describeGeo, formatCoordinates, getMapUrl} from '@/lib/geo';

export function getLocationTitle(location: Pick<LocationDetails, 'id' | 'name'>): string {
    return location.name?.trim() || `Unnamed location (${location.id})`;
}

export function LocationSummaryCard({location}: { location: LocationDetails }) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>{getLocationTitle(location)}</CardTitle>
            </CardHeader>
            <CardContent>
                <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                    <DetailField label="URI" className="min-w-0 font-mono text-base sm:text-xl">
                        {location_slug + encodeURIComponent(location.id)}
                    </DetailField>
                    <DetailField label="Status">
                        {location.status ? (
                            <StatusBadge
                                status={location.status}
                                label={getLocationStatusLabel(location.status)}
                            />
                        ) : '—'}
                    </DetailField>
                    <DetailField label="Slug" className="font-mono">{location.slug || '—'}</DetailField>
                    <DetailField label="Type">{getLocationTypeLabel(location.type) || '—'}</DetailField>
                    <DetailField label="Parent">
                        {location.location ? (
                            <Link href={`/location/${encodeURIComponent(location.location.id)}`}
                                  className={linkClassName}>
                                {getLocationTitle(location.location)}
                            </Link>
                        ) : '—'}
                    </DetailField>
                    <DetailField label="Description" className="sm:col-span-2">
                        {location.description || '—'}
                    </DetailField>
                    <DetailField label="Geography" className="sm:col-span-2">
                        {location.geo == null ? '—' : <LocationGeo geo={location.geo}/>}
                    </DetailField>
                </dl>
            </CardContent>
        </Card>
    );
}

/** A point as coordinates with a map link; anything else by its shape, with the raw data behind "Details". */
function LocationGeo({geo}: { geo: unknown }) {
    const summary = describeGeo(geo);
    if (summary.kind === 'point') {
        return (
            <span className="flex flex-wrap items-baseline gap-x-3">
                <span className="font-mono">{formatCoordinates(summary.latitude, summary.longitude)}</span>
                <a href={getMapUrl(summary.latitude, summary.longitude)} target="_blank" rel="noopener noreferrer"
                   className={linkClassName}>
                    View on map
                </a>
            </span>
        );
    }

    return (
        <details>
            <summary className="cursor-pointer">{summary.kind === 'shape' ? summary.type : 'Geographic data'}</summary>
            <pre className="mt-2 overflow-x-auto whitespace-pre-wrap bg-muted p-3 text-xs">
                {JSON.stringify(geo, null, 2) ?? String(geo)}
            </pre>
        </details>
    );
}
