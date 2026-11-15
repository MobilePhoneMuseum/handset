import assert from 'node:assert/strict';
import {ApolloClient, ApolloLink, gql, InMemoryCache, Observable} from '@apollo/client';
import {describe, it} from 'node:test';
import {invalidateProductCache} from './product-cache.ts';

const PRODUCTS_QUERY = gql`
    query ProductsForCacheTest($limit: Int!, $page: Int!, $filter: JSON) {
        product(limit: $limit, page: $page, filter: $filter) {
            id
        }
        product_aggregated(filter: $filter) {
            count {
                id
            }
        }
    }
`;

const PRODUCT_COUNT_QUERY = gql`
    query ProductCountForCacheTest($filter: JSON) {
        product_aggregated(filter: $filter) {
            count {
                id
            }
        }
    }
`;

const BRANDS_QUERY = gql`
    query BrandsForCacheTest {
        brand {
            id
            name
        }
    }
`;

function productData(id) {
    return {
        product: [{__typename: 'product', id}],
        product_aggregated: [{
            __typename: 'product_aggregated',
            count: {__typename: 'count', id: '1'},
        }],
    };
}

function createClient({failRefetch = false} = {}) {
    let requestCount = 0;
    const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new ApolloLink(() => new Observable((observer) => {
            requestCount += 1;
            if (failRefetch) {
                observer.error(new Error('Network unavailable'));
                return;
            }

            observer.next({data: productData('refetched-product')});
            observer.complete();
        })),
    });

    return {client, getRequestCount: () => requestCount};
}

describe('product cache invalidation', () => {
    it('evicts product list and count variants across pagination and filters', async () => {
        const {client} = createClient();
        const variants = [
            {limit: 20, page: 1, filter: {status: {_eq: 'published'}}},
            {limit: 20, page: 2, filter: {status: {_eq: 'draft'}}},
        ];

        variants.forEach((variables, index) => {
            client.cache.writeQuery({
                query: PRODUCTS_QUERY,
                variables,
                data: productData(`cached-product-${index}`),
            });
            client.cache.writeQuery({
                query: PRODUCT_COUNT_QUERY,
                variables,
                data: {product_aggregated: productData(`cached-product-${index}`).product_aggregated},
            });
        });

        await invalidateProductCache(client);

        for (const variables of variants) {
            assert.equal(client.cache.readQuery({query: PRODUCTS_QUERY, variables}), null);
            assert.equal(client.cache.readQuery({query: PRODUCT_COUNT_QUERY, variables}), null);
        }
        for (let index = 0; index < variants.length; index += 1) {
            const cacheId = client.cache.identify({__typename: 'product', id: `cached-product-${index}`});
            assert.ok(cacheId);
            assert.ok(client.cache.extract()[cacheId]);
        }
        client.stop();
    });

    it('evicts only the targeted product entity and preserves unrelated product entities', async () => {
        const {client} = createClient();
        const targetId = 'target-product';
        const unrelatedId = 'unrelated-product';
        const variables = {limit: 20, page: 1, filter: {status: {_eq: 'published'}}};

        client.cache.writeQuery({query: PRODUCTS_QUERY, variables, data: productData(targetId)});
        client.cache.writeQuery({
            query: PRODUCTS_QUERY,
            variables: {...variables, page: 2},
            data: productData(unrelatedId),
        });

        const targetCacheId = client.cache.identify({__typename: 'product', id: targetId});
        const unrelatedCacheId = client.cache.identify({__typename: 'product', id: unrelatedId});
        assert.ok(targetCacheId);
        assert.ok(unrelatedCacheId);
        assert.ok(client.cache.extract()[targetCacheId]);
        assert.ok(client.cache.extract()[unrelatedCacheId]);

        await invalidateProductCache(client, targetId);

        assert.equal(client.cache.extract()[targetCacheId], undefined);
        assert.ok(client.cache.extract()[unrelatedCacheId]);
        assert.equal(client.cache.readQuery({query: PRODUCTS_QUERY, variables}), null);
        assert.equal(client.cache.readQuery({query: PRODUCTS_QUERY, variables: {...variables, page: 2}}), null);
        client.stop();
    });

    it('evicts every targeted product entity in a batch and preserves unrelated products', async () => {
        const {client} = createClient();
        const ids = ['product-1', 'product-2', 'unrelated-product'];
        ids.forEach((id, index) => client.cache.writeQuery({
            query: PRODUCTS_QUERY,
            variables: {limit: 20, page: index + 1},
            data: productData(id),
        }));

        assert.equal(await invalidateProductCache(client, ids.slice(0, 2)), true);
        for (const id of ids.slice(0, 2)) {
            assert.equal(client.cache.extract()[client.cache.identify({__typename: 'product', id})], undefined);
        }
        assert.ok(client.cache.extract()[client.cache.identify({__typename: 'product', id: ids[2]})]);
        client.stop();
    });

    it('refetches active product queries and leaves unrelated cached fields intact', async () => {
        const {client, getRequestCount} = createClient();
        const variables = {limit: 20, page: 1, filter: {status: {_eq: 'published'}}};
        client.cache.writeQuery({query: PRODUCTS_QUERY, variables, data: productData('cached-product')});
        client.cache.writeQuery({
            query: BRANDS_QUERY,
            data: {brand: [{__typename: 'brand', id: 'brand-1', name: 'Example'}]},
        });
        const subscription = client.watchQuery({query: PRODUCTS_QUERY, variables}).subscribe(() => {
        });

        const refreshSucceeded = await invalidateProductCache(client);

        assert.equal(refreshSucceeded, true);
        assert.equal(getRequestCount(), 1);
        assert.equal(client.cache.readQuery({query: PRODUCTS_QUERY, variables})?.product[0]?.id, 'refetched-product');
        assert.equal(client.cache.readQuery({query: BRANDS_QUERY})?.brand[0]?.name, 'Example');
        subscription.unsubscribe();
        client.stop();
    });

    it('does not throw when an active product query fails to refetch', async () => {
        const {client, getRequestCount} = createClient({failRefetch: true});
        const variables = {limit: 20, page: 1, filter: {status: {_eq: 'published'}}};
        client.cache.writeQuery({query: PRODUCTS_QUERY, variables, data: productData('cached-product')});
        const subscription = client.watchQuery({query: PRODUCTS_QUERY, variables}).subscribe({
            error() {
                // The failed refresh is expected; it must not affect mutation success.
            },
        });

        assert.equal(await invalidateProductCache(client), false);

        assert.ok(getRequestCount() >= 1);
        subscription.unsubscribe();
        client.stop();
    });
});