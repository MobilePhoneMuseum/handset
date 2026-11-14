import type {ApolloClient} from '@apollo/client';

export async function invalidateProductCache(client: ApolloClient) {
    try {
        await client.refetchQueries({
            updateCache(cache) {
                cache.evict({id: 'ROOT_QUERY', fieldName: 'product'});
                cache.evict({id: 'ROOT_QUERY', fieldName: 'product_aggregated'});
            },
        });
    } catch {
        // A failed list refresh should not undo a successful product creation.
    }
}