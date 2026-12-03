import type {ApolloClient} from '@apollo/client';

export async function invalidateDonorCache(client: ApolloClient) {
    try {
        await client.refetchQueries({
            updateCache(cache) {
                cache.evict({id: 'ROOT_QUERY', fieldName: 'donor'});
                cache.evict({id: 'ROOT_QUERY', fieldName: 'donor_aggregated'});
            },
        });
    } catch {
        // A failed list refresh should not undo a successful donor creation.
    }
}
