import {parse} from 'graphql';
import type {TypedDocumentNode} from '@graphql-typed-document-node/core';
import type {ApolloClient} from '@apollo/client';
import type {QueryProductsQuery} from '@/types/gql/graphql';
import type {QuickScanProduct} from '@/app/quick-scan/queries';

export type LocationId = string;

export type ArchiveLocationFilter = {
    _and?: ArchiveLocationFilter[];
    location?: {
        id?: {
            _eq?: LocationId | number;
            _null?: boolean;
        };
    };
    status?: {
        _eq?: string;
    };
};

export function buildLocationFilterVariables(
    parentId: LocationId | null,
    search: string,
    status: string,
): ArchiveLocationFilter | undefined {
    const hasGlobalFilters = Boolean(search.trim() || status !== 'all');
    const filters: ArchiveLocationFilter[] = [];

    if (!hasGlobalFilters) {
        filters.push(parentId
            ? {location: {id: {_eq: parentId}}}
            : {location: {id: {_null: true}}});
    }
    if (status !== 'all') {
        filters.push({status: {_eq: status}});
    }

    if (filters.length === 0) return undefined;
    return filters.length === 1 ? filters[0] : {_and: filters};
}

export type LocationRow = {
    id: LocationId;
    status: string | null;
    slug: string | null;
    name: string | null;
    description: string | null;
    type: string | null;
    geo: unknown | null;
    location: {
        id: LocationId;
        name: string | null;
    } | null;
};

export type LocationListQueryVariables = {
    limit?: number | null;
    page?: number | null;
    search?: string | null;
    filter?: ArchiveLocationFilter | null;
    sort?: string[] | null;
};

export type LocationListQueryResult = {
    archive_location: LocationRow[] | null;
    archive_location_aggregated: Array<{
        count: {
            id: number | null;
        } | null;
    } | null> | null;
};

export type LocationParentQueryVariables = {
    id: LocationId;
};

export type LocationParentQueryResult = {
    archive_location_by_id: Pick<LocationRow, 'id' | 'name' | 'status' | 'slug' | 'description' | 'type' | 'geo' | 'location'> | null;
};

export type LocationDetails = NonNullable<LocationParentQueryResult['archive_location_by_id']>;

export type LocationProductsQueryVariables = {
    id: LocationId;
    limit?: number | null;
    page?: number | null;
    sort?: string[] | null;
};

export type LocationProductsQueryResult = {
    archive_location_by_id: {
        id: LocationId;
        contains_products: Array<QueryProductsQuery['product'][number] | null> | null;
        contains_products_func: { count: number | null } | null;
    } | null;
};

export type LocationAncestorPath = {
    locations: Array<Pick<LocationRow, 'id' | 'name'>>;
    missingAncestor: boolean;
    cycle: boolean;
    error: boolean;
};

export async function resolveLocationAncestorPath(
    location: NonNullable<LocationParentQueryResult['archive_location_by_id']>,
    fetchLocation: (id: LocationId) => Promise<LocationParentQueryResult['archive_location_by_id']>,
): Promise<LocationAncestorPath> {
    const locations: LocationAncestorPath['locations'] = [];
    const visited = new Set<LocationId>();
    let current: LocationParentQueryResult['archive_location_by_id'] = location;
    let missingAncestor = false;
    let cycle = false;
    let error = false;

    while (current) {
        if (visited.has(current.id)) {
            cycle = true;
            break;
        }
        visited.add(current.id);
        locations.unshift({id: current.id, name: current.name});

        const parentId = current.location?.id;
        if (!parentId) break;
        if (visited.has(parentId)) {
            cycle = true;
            break;
        }

        try {
            current = await fetchLocation(parentId);
        } catch {
            error = true;
            break;
        }
        if (!current) missingAncestor = true;
    }

    return {locations, missingAncestor, cycle, error};
}

export type LocationParentCheck =
    | { ok: true; parent: LocationDetails }
    | { ok: false; error: string };

/**
 * Checks that `parentId` can become the parent of `locationId` without creating a cycle.
 * Errors thrown by `fetchLocation` are left for the caller to report.
 */
export async function checkLocationParent(
    locationId: LocationId,
    parentId: LocationId,
    fetchLocation: (id: LocationId) => Promise<LocationParentQueryResult['archive_location_by_id']>,
): Promise<LocationParentCheck> {
    const parent = await fetchLocation(parentId);
    if (!parent) {
        return {ok: false, error: 'No accessible location was found for this ID. Check the link and try again.'};
    }
    if (String(parent.id) === String(locationId)) {
        return {ok: false, error: 'A location cannot be its own parent. Choose a different location.'};
    }

    const ancestorPath = await resolveLocationAncestorPath(parent, fetchLocation);
    if (ancestorPath.error || ancestorPath.missingAncestor || ancestorPath.cycle) {
        return {
            ok: false,
            error: 'Unable to verify the full parent hierarchy. Resolve the inaccessible or cyclic location chain and try again.',
        };
    }
    if (ancestorPath.locations.some((ancestor) => String(ancestor.id) === String(locationId))) {
        return {
            ok: false,
            error: 'This parent is already inside the location being updated. Choose a different parent to avoid a cycle.',
        };
    }

    return {ok: true, parent};
}

export const LOCATION_LIST_QUERY = parse(/* GraphQL */ `
    query QueryLocations(
        $limit: Int
        $page: Int
        $search: String
        $filter: archive_location_filter
        $sort: [String]
    ) {
        archive_location(
            limit: $limit
            page: $page
            search: $search
            filter: $filter
            sort: $sort
        ) {
            id
            status
            slug
            name
            description
            type
            geo
            location {
                id
                name
            }
        }
        archive_location_aggregated(search: $search, filter: $filter) {
            count {
                id
            }
        }
    }
`) as TypedDocumentNode<LocationListQueryResult, LocationListQueryVariables>;

export const LOCATION_PARENT_QUERY = parse(/* GraphQL */ `
    query QueryLocationParent($id: ID!) {
        archive_location_by_id(id: $id) {
            id
            name
            status
            slug
            description
            type
            geo
            location {
                id
                name
            }
        }
    }
`) as TypedDocumentNode<LocationParentQueryResult, LocationParentQueryVariables>;

export const LOCATION_PRODUCTS_QUERY = parse(/* GraphQL */ `
    query QueryLocationProducts($id: ID!, $limit: Int, $page: Int, $sort: [String]) {
        archive_location_by_id(id: $id) {
            id
            contains_products(limit: $limit, page: $page, sort: $sort) {
                id
                status
                imei
                description
                location {
                    id
                    slug
                    name
                    type
                }
                model_id {
                    id
                    name
                    display_name
                    brand_id {
                        id
                        name
                    }
                    slug
                }
            }
            contains_products_func {
                count
            }
        }
    }
`) as TypedDocumentNode<LocationProductsQueryResult, LocationProductsQueryVariables>;

export type LocationAuditProductsQueryResult = {
    archive_location_by_id: {
        id: LocationId;
        contains_products: Array<QuickScanProduct | null> | null;
    } | null;
};

// Every product at the location (limit -1), in the shape Quick Scan lookups return so scanned products can join the list.
export const LOCATION_AUDIT_PRODUCTS_QUERY = parse(/* GraphQL */ `
    query QueryLocationAuditProducts($id: ID!) {
        archive_location_by_id(id: $id) {
            id
            contains_products(limit: -1, sort: ["id"]) {
                id
                status
                imei
                description
                location {
                    id
                    name
                    slug
                    type
                }
                model_id {
                    id
                    name
                    display_name
                    brand_id {
                        id
                        name
                    }
                }
            }
        }
    }
`) as TypedDocumentNode<LocationAuditProductsQueryResult, { id: LocationId }>;

export async function lookupLocationById(client: ApolloClient, id: LocationId) {
    const result = await client.query({
        query: LOCATION_PARENT_QUERY,
        variables: {id},
        fetchPolicy: 'network-only',
    });

    return result.data?.archive_location_by_id ?? null;
}

export type LocationSelectItem = {
    id: LocationId;
    name: string | null;
    slug: string | null;
    type: string | null;
    status?: string | null;
    location?: { id: LocationId; name: string | null } | null;
};

export const SEARCH_LOCATIONS = parse(/* GraphQL */ `
    query SearchLocations($search: String, $limit: Int) {
        archive_location(search: $search, limit: $limit, sort: ["name"]) {
            id
            name
            slug
            type
            status
            location {
                id
                name
            }
        }
    }
`) as TypedDocumentNode<{ archive_location: LocationSelectItem[] }, { search?: string; limit?: number }>;
