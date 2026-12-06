// Directus stores a location's geography as GeoJSON; most are a single point.

export type GeoSummary =
    | { kind: 'point'; latitude: number; longitude: number }
    | { kind: 'shape'; type: string }
    | { kind: 'unknown' };

const isCoordinate = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

export function describeGeo(geo: unknown): GeoSummary {
    if (!geo || typeof geo !== 'object') return {kind: 'unknown'};
    const {type, coordinates} = geo as { type?: unknown; coordinates?: unknown };
    if (type === 'Point' && Array.isArray(coordinates)) {
        // GeoJSON puts longitude first.
        const [longitude, latitude] = coordinates;
        if (isCoordinate(latitude) && isCoordinate(longitude)) return {kind: 'point', latitude, longitude};
    }
    return typeof type === 'string' && type ? {kind: 'shape', type} : {kind: 'unknown'};
}

/** "51.50735, -0.12776": latitude first, as maps and people read it, to about a metre. */
export function formatCoordinates(latitude: number, longitude: number): string {
    const round = (value: number) => String(Number(value.toFixed(5)));
    return `${round(latitude)}, ${round(longitude)}`;
}

export function getMapUrl(latitude: number, longitude: number): string {
    return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`;
}
