import type {ApolloClient} from '@apollo/client';

/** Drops cached location lists so tables and trees refetch after a location changes. */
export function invalidateLocationLists(client: ApolloClient) {
    client.cache.evict({id: 'ROOT_QUERY', fieldName: 'archive_location'});
    client.cache.evict({id: 'ROOT_QUERY', fieldName: 'archive_location_aggregated'});
    client.cache.gc();
}
