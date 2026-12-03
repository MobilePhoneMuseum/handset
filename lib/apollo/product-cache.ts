import type {ApolloCache, ApolloClient} from '@apollo/client';

const LOCATION_ENTITY_PREFIX = 'archive_location:';
const LOCATION_PRODUCT_FIELDS = ['contains_products', 'contains_products_func'] as const;

function hasLocationProductField(value: object): boolean {
    return Object.keys(value).some((storeFieldName) =>
        LOCATION_PRODUCT_FIELDS.some((fieldName) =>
            storeFieldName === fieldName || storeFieldName.startsWith(`${fieldName}(`)));
}

/** Drops cached location product lists and counts so location pages refetch after products move. */
function evictLocationProductFields(cache: ApolloCache) {
    const snapshot = cache.extract() as Record<string, unknown>;
    for (const id of Object.keys(snapshot)) {
        if (!id.startsWith(LOCATION_ENTITY_PREFIX)) continue;
        for (const fieldName of LOCATION_PRODUCT_FIELDS) cache.evict({id, fieldName});
    }

    // Location product queries that omit the location id are stored inline under ROOT_QUERY.
    cache.modify({
        id: 'ROOT_QUERY',
        fields: {
            archive_location_by_id(value, {DELETE, isReference}) {
                if (!value || typeof value !== 'object' || isReference(value)) return value;
                return hasLocationProductField(value) ? DELETE : value;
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
                evictLocationProductFields(cache);
            },
        });
        return true;
    } catch {
        return false;
    }
}
