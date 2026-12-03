import type {ApolloCache, ApolloClient} from '@apollo/client';

const LOCATION_PRODUCT_FIELDS = ['contains_products', 'contains_products_func'] as const;

function hasRelationField(value: object, fieldNames: readonly string[]): boolean {
    return Object.keys(value).some((storeFieldName) =>
        fieldNames.some((fieldName) =>
            storeFieldName === fieldName || storeFieldName.startsWith(`${fieldName}(`)));
}

/**
 * Drops cached relation lists and counts (such as a location's products) from every cached location,
 * so location pages refetch after items move.
 */
export function evictLocationRelationFields(cache: ApolloCache, fieldNames: readonly string[]) {
    const snapshot = cache.extract() as Record<string, unknown>;
    for (const id of Object.keys(snapshot)) {
        if (!id.startsWith('archive_location:')) continue;
        for (const fieldName of fieldNames) cache.evict({id, fieldName});
    }

    // Location queries that omit the location id are stored inline under ROOT_QUERY.
    cache.modify({
        id: 'ROOT_QUERY',
        fields: {
            archive_location_by_id(value, {DELETE, isReference}) {
                if (!value || typeof value !== 'object' || isReference(value)) return value;
                return hasRelationField(value, fieldNames) ? DELETE : value;
            },
        },
    });
}

export async function invalidateProductCache(client: ApolloClient, productId?: string | string[]): Promise<boolean> {
    try {
        await client.refetchQueries({
            updateCache(cache) {
                if (productId) {
                    for (const id of Array.isArray(productId) ? productId : [productId]) {
                        const entityId = cache.identify({__typename: 'product', id});
                        if (entityId) cache.evict({id: entityId});
                    }
                }
                cache.evict({id: 'ROOT_QUERY', fieldName: 'product'});
                cache.evict({id: 'ROOT_QUERY', fieldName: 'product_aggregated'});
                evictLocationRelationFields(cache, LOCATION_PRODUCT_FIELDS);
            },
        });
        return true;
    } catch {
        return false;
    }
}
