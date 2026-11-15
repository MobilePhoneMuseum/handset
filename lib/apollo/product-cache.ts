import type {ApolloClient} from '@apollo/client';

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
            },
        });
        return true;
    } catch {
        return false;
    }
}