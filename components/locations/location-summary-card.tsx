import React from 'react';
import Link from 'next/link';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {DetailField} from '@/components/detail-field';
import {StatusBadge} from '@/components/status-badge';
import {getLocationStatusLabel} from '@/app/locations/location-status';
import type {LocationDetails} from '@/app/locations/location-queries';
import {getLocationTypeLabel} from '@/lib/location-type';
import {location_slug} from '@/lib/location-slug';

export function getLocationTitle(location: Pick<LocationDetails, 'id' | 'name'>): string {
    return location.name?.trim() || `Unnamed location (${location.id})`;
}

export function LocationSummaryCard({location}: { location: LocationDetails }) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>{location.name || 'Unnamed location'}</CardTitle>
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
                            <Link
                                href={`/location/${encodeURIComponent(location.location.id)}`}
                                className="text-primary underline-offset-4 hover:underline"
                            >
                                {location.location.name || 'Unnamed parent'}
                            </Link>
                        ) : '—'}
                    </DetailField>
                    <DetailField label="Description" className="sm:col-span-2">
                        {location.description || '—'}
                    </DetailField>
                    <DetailField label="Geography" className="sm:col-span-2">
                        {location.geo == null ? (
                            '—'
                        ) : (
                            <pre className="overflow-x-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">
                                {JSON.stringify(location.geo, null, 2) ?? String(location.geo)}
                            </pre>
                        )}
                    </DetailField>
                </dl>
            </CardContent>
        </Card>
    );
}
