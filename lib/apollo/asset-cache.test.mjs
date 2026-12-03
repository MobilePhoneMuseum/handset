import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {ApolloClient, ApolloLink, gql, InMemoryCache, Observable} from '@apollo/client';
import {describe, it} from 'node:test';
import typescript from 'typescript';

const source = await readFile(new URL('./asset-cache.ts', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const require = createRequire(import.meta.url);
const cacheModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === '@/lib/apollo/product-cache') return require('./product-cache.ts');
        throw new Error(`Unexpected asset cache dependency: ${specifier}`);
    },
    cacheModule,
    cacheModule.exports,
);
const {invalidateAssetCache} = cacheModule.exports;

const ASSETS_QUERY = gql`
    query AssetsForCacheTest($limit: Int!, $page: Int!) {
        asset(limit: $limit, page: $page) {
            id
        }
        asset_aggregated {
            count {
                id
            }
        }
    }
`;

const LOCATION_QUERY = gql`
    query LocationForAssetCacheTest($id: ID!) {
        archive_location_by_id(id: $id) {
            id
            name
            assets {
                id
            }
            assets_func {
                count
            }
            contains_products {
                id
            }
        }
    }
`;

const LOCATION_NAME_QUERY = gql`
    query LocationNameForAssetCacheTest($id: ID!) {
        archive_location_by_id(id: $id) {
            id
            name
        }
    }
`;

const LOCATION_PRODUCTS_QUERY = gql`
    query LocationProductsForAssetCacheTest($id: ID!) {
        archive_location_by_id(id: $id) {
            id
            contains_products {
                id
            }
        }
    }
`;

function assetData(id) {
    return {
        asset: [{__typename: 'asset', id}],
        asset_aggregated: [{__typename: 'asset_aggregated', count: {__typename: 'count', id: 1}}],
    };
}

function locationData(locationId) {
    return {
        archive_location_by_id: {
            __typename: 'archive_location',
            id: locationId,
            name: 'Storage',
            assets: [{__typename: 'asset', id: 'asset-at-location'}],
            assets_func: {__typename: 'count_functions', count: 1},
            contains_products: [{__typename: 'product', id: 'product-1'}],
        },
    };
}

function createClient({failRefetch = false} = {}) {
    return new ApolloClient({
        cache: new InMemoryCache(),
        link: new ApolloLink(() => new Observable((observer) => {
            if (failRefetch) {
                observer.error(new Error('Network unavailable'));
                return;
            }
            observer.next({data: assetData('refetched-asset')});
            observer.complete();
        })),
    });
}

describe('asset cache invalidation', () => {
    it('evicts asset lists and counts across pages', async () => {
        const client = createClient();
        for (const page of [1, 2]) {
            client.cache.writeQuery({
                query: ASSETS_QUERY,
                variables: {limit: 20, page},
                data: assetData(`asset-${page}`)
            });
        }

        assert.equal(await invalidateAssetCache(client), true);

        for (const page of [1, 2]) {
            assert.equal(client.cache.readQuery({query: ASSETS_QUERY, variables: {limit: 20, page}}), null);
        }
        client.stop();
    });

    it('evicts the targeted assets only', async () => {
        const client = createClient();
        ['asset-1', 'asset-2', 'asset-3'].forEach((id, index) => client.cache.writeQuery({
            query: ASSETS_QUERY,
            variables: {limit: 20, page: index + 1},
            data: assetData(id),
        }));

        await invalidateAssetCache(client, ['asset-1', 'asset-2']);

        const snapshot = client.cache.extract();
        assert.equal(snapshot[client.cache.identify({__typename: 'asset', id: 'asset-1'})], undefined);
        assert.equal(snapshot[client.cache.identify({__typename: 'asset', id: 'asset-2'})], undefined);
        assert.ok(snapshot[client.cache.identify({__typename: 'asset', id: 'asset-3'})]);
        client.stop();
    });

    it('drops location asset lists but keeps location details and product lists', async () => {
        const client = createClient();
        client.cache.writeQuery({query: LOCATION_QUERY, variables: {id: 'loc-1'}, data: locationData('loc-1')});

        await invalidateAssetCache(client, 'asset-at-location');

        assert.equal(client.cache.readQuery({query: LOCATION_QUERY, variables: {id: 'loc-1'}}), null);
        assert.equal(
            client.cache.readQuery({query: LOCATION_NAME_QUERY, variables: {id: 'loc-1'}})?.archive_location_by_id.name,
            'Storage',
        );
        assert.deepEqual(
            client.cache.readQuery({query: LOCATION_PRODUCTS_QUERY, variables: {id: 'loc-1'}})
                ?.archive_location_by_id.contains_products.map((product) => product.id),
            ['product-1'],
        );
        client.stop();
    });

    it('reports failure when refetching fails', async () => {
        const client = createClient({failRefetch: true});
        client.watchQuery({query: ASSETS_QUERY, variables: {limit: 20, page: 1}}).subscribe({error: () => undefined});
        await new Promise((resolve) => setTimeout(resolve, 0));

        assert.equal(await invalidateAssetCache(client), false);
        client.stop();
    });
});
