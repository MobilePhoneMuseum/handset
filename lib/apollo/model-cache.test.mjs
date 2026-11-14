import assert from 'node:assert/strict';
import {ApolloClient, ApolloLink, gql, InMemoryCache, Observable} from '@apollo/client';
import {describe, it} from 'node:test';
import {invalidateModelCache} from './model-cache.ts';

const MODELS_QUERY = gql`
    query ModelsForCacheTest($limit: Int!, $page: Int!, $filter: JSON) {
        model(limit: $limit, page: $page, filter: $filter) {
            id
            name
        }
        model_aggregated(filter: $filter) {
            count {
                id
            }
        }
    }
`;

const MODEL_COUNT_QUERY = gql`
    query ModelCountForCacheTest($filter: JSON) {
        model_aggregated(filter: $filter) {
            count {
                id
            }
        }
    }
`;

const BRANDS_QUERY = gql`
    query BrandsForModelCacheTest {
        brand {
            id
            name
        }
    }
`;

function modelData(id, name = 'Cached model') {
    return {
        model: [{__typename: 'model', id, name}],
        model_aggregated: [{
            __typename: 'model_aggregated',
            count: {__typename: 'count', id: '1'},
        }],
    };
}

function createClient({failRefetch = false} = {}) {
    const requestNames = [];
    const client = new ApolloClient({
        cache: new InMemoryCache(),
        link: new ApolloLink((operation) => new Observable((observer) => {
            requestNames.push(operation.operationName);
            if (failRefetch) {
                observer.error(new Error('Network unavailable'));
                return;
            }

            if (operation.operationName === 'ModelCountForCacheTest') {
                observer.next({data: {model_aggregated: modelData('refetched-model').model_aggregated}});
            } else {
                observer.next({data: modelData('refetched-model', 'Refetched model')});
            }
            observer.complete();
        })),
    });

    return {client, getRequestNames: () => requestNames};
}

describe('model cache invalidation', () => {
    it('evicts model list and count variants across pagination and filters', async () => {
        const {client} = createClient();
        const variants = [
            {limit: 20, page: 1, filter: {status: {_eq: 'published'}}},
            {limit: 20, page: 2, filter: {status: {_eq: 'draft'}}},
        ];

        variants.forEach((variables, index) => {
            client.cache.writeQuery({
                query: MODELS_QUERY,
                variables,
                data: modelData(`cached-model-${index}`),
            });
            client.cache.writeQuery({
                query: MODEL_COUNT_QUERY,
                variables,
                data: {model_aggregated: modelData(`cached-model-${index}`).model_aggregated},
            });
        });

        await invalidateModelCache(client);

        for (const variables of variants) {
            assert.equal(client.cache.readQuery({query: MODELS_QUERY, variables}), null);
            assert.equal(client.cache.readQuery({query: MODEL_COUNT_QUERY, variables}), null);
        }
        client.stop();
    });

    it('refetches active model list and aggregate queries and preserves unrelated cache data', async () => {
        const {client, getRequestNames} = createClient();
        const variables = {limit: 20, page: 1, filter: {status: {_eq: 'published'}}};
        client.cache.writeQuery({query: MODELS_QUERY, variables, data: modelData('cached-model')});
        client.cache.writeQuery({
            query: MODEL_COUNT_QUERY,
            variables: {filter: variables.filter},
            data: {model_aggregated: modelData('cached-model').model_aggregated},
        });
        client.cache.writeQuery({
            query: BRANDS_QUERY,
            data: {brand: [{__typename: 'brand', id: 'brand-1', name: 'Example'}]},
        });
        const modelsSubscription = client.watchQuery({query: MODELS_QUERY, variables}).subscribe(() => {
        });
        const countSubscription = client.watchQuery({
            query: MODEL_COUNT_QUERY,
            variables: {filter: variables.filter},
        }).subscribe(() => {
        });

        await invalidateModelCache(client);

        assert.ok(getRequestNames().includes('ModelsForCacheTest'));
        assert.ok(getRequestNames().includes('ModelCountForCacheTest'));
        assert.equal(client.cache.readQuery({query: MODELS_QUERY, variables})?.model[0]?.id, 'refetched-model');
        assert.equal(client.cache.readQuery({
            query: MODEL_COUNT_QUERY,
            variables: {filter: variables.filter},
        })?.model_aggregated[0]?.count?.id, '1');
        assert.equal(client.cache.readQuery({query: BRANDS_QUERY})?.brand[0]?.name, 'Example');
        modelsSubscription.unsubscribe();
        countSubscription.unsubscribe();
        client.stop();
    });

    it('does not throw when an active model query fails to refetch', async () => {
        const {client, getRequestNames} = createClient({failRefetch: true});
        const variables = {limit: 20, page: 1, filter: {status: {_eq: 'published'}}};
        client.cache.writeQuery({query: MODELS_QUERY, variables, data: modelData('cached-model')});
        const subscription = client.watchQuery({query: MODELS_QUERY, variables}).subscribe({
            error() {
                // The failed refresh is expected; it must not affect model creation.
            },
        });

        await assert.doesNotReject(invalidateModelCache(client));

        assert.ok(getRequestNames().includes('ModelsForCacheTest'));
        subscription.unsubscribe();
        client.stop();
    });
});