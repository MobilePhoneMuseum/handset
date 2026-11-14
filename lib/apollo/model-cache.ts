import type {ApolloClient} from '@apollo/client';

export async function invalidateModelCache(client: ApolloClient) {
    try {
        await client.refetchQueries({
            updateCache(cache) {
                cache.evict({id: 'ROOT_QUERY', fieldName: 'model'});
                cache.evict({id: 'ROOT_QUERY', fieldName: 'model_aggregated'});
            },
        });
    } catch {
        // A failed list refresh should not undo a successful model creation.
    }
}