import type {ApolloClient} from '@apollo/client';
import {evictLocationRelationFields} from '@/lib/apollo/product-cache';

const LOCATION_ASSET_FIELDS = ['assets', 'assets_func'] as const;

/**
 * Drops cached asset lists, counts and location asset lists, plus the given assets, then refetches
 * active queries. Product pages list linked assets through the root `asset` field, so they refetch too.
 */
export async function invalidateAssetCache(client: ApolloClient, assetId?: string | string[]): Promise<boolean> {
    try {
        await client.refetchQueries({
            updateCache(cache) {
                if (assetId) {
                    for (const id of Array.isArray(assetId) ? assetId : [assetId]) {
                        const entityId = cache.identify({__typename: 'asset', id});
                        if (entityId) cache.evict({id: entityId});
                    }
                }
                cache.evict({id: 'ROOT_QUERY', fieldName: 'asset'});
                cache.evict({id: 'ROOT_QUERY', fieldName: 'asset_aggregated'});
                evictLocationRelationFields(cache, LOCATION_ASSET_FIELDS);
            },
        });
        return true;
    } catch {
        return false;
    }
}
