import type {ApolloClient} from '@apollo/client';

type LocationChangeListener = () => void;

const locationChangeListeners = new WeakMap<ApolloClient, Set<LocationChangeListener>>();

/**
 * Notifies views that keep their own copy of location data (such as the location tree) after
 * invalidateLocationLists runs for the same client. Returns an unsubscribe function.
 */
export function subscribeToLocationChanges(client: ApolloClient, listener: LocationChangeListener): () => void {
    let listeners = locationChangeListeners.get(client);
    if (!listeners) {
        listeners = new Set();
        locationChangeListeners.set(client, listeners);
    }
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

/** Drops cached location lists so tables and trees refetch after a location changes. */
export function invalidateLocationLists(client: ApolloClient) {
    client.cache.evict({id: 'ROOT_QUERY', fieldName: 'archive_location'});
    client.cache.evict({id: 'ROOT_QUERY', fieldName: 'archive_location_aggregated'});
    client.cache.gc();
    locationChangeListeners.get(client)?.forEach((listener) => listener());
}
