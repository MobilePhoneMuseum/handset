import type {ApolloClient} from '@apollo/client';

export async function invalidateProductCache(client: ApolloClient, productId?: string): Promise<boolean> {
    try {
        await client.refetchQueries({
            updateCache(cache) {
                if (productId) {
                    const entityId = cache.identify({__typename: 'product', id: productId});
                    if (entityId) cache.evict({id: entityId});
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