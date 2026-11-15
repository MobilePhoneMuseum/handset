import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {print} from 'graphql';
import {ApolloClient, ApolloLink, InMemoryCache, Observable} from '@apollo/client';
import {UPDATE_LOCATION_PARENT} from './new/queries.ts';
import {LOCATION_PARENT_QUERY, LOCATION_PRODUCTS_QUERY, lookupLocationById} from './location-queries.ts';

describe('LOCATION_PRODUCTS_QUERY', () => {
    it('pages contained products, selects product-table fields, and requests their count', () => {
        const query = print(LOCATION_PRODUCTS_QUERY);

        assert.match(query, /archive_location_by_id\(id: \$id\)/);
        assert.match(query, /contains_products\(limit: \$limit, page: \$page, sort: \$sort\)/);
        for (const field of ['id', 'status', 'imei', 'description', 'location', 'model_id']) {
            assert.match(query, new RegExp(`\\b${field}\\b`));
        }
        assert.match(query, /contains_products_func\s*\{\s*count\s*\}/);
        assert.match(query, /display_name/);
        assert.match(query, /brand_id/);
    });
});

describe('lookupLocationById', () => {
    it('requests the location by ID from the network and returns it', async () => {
        const location = {id: 'loc-1', name: 'Storage'};
        let queryOptions;
        const client = {
            async query(options) {
                queryOptions = options;
                return {data: {archive_location_by_id: location}};
            },
        };

        assert.equal(await lookupLocationById(client, location.id), location);
        assert.equal(queryOptions.query, LOCATION_PARENT_QUERY);
        assert.deepEqual(queryOptions.variables, {id: location.id});
        assert.equal(queryOptions.fetchPolicy, 'network-only');
    });

    it('returns null when the requested location does not exist', async () => {
        const client = {query: async () => ({data: {archive_location_by_id: null}})};

        assert.equal(await lookupLocationById(client, 'missing-location'), null);
    });

    it('propagates lookup failures', async () => {
        const failure = new Error('Forbidden');
        const client = {
            query: async () => {
                throw failure;
            }
        };

        await assert.rejects(lookupLocationById(client, 'private-location'), failure);
    });
});

describe('UpdateLocationParent cache behavior', () => {
    function createClient() {
        return new ApolloClient({
            cache: new InMemoryCache(),
            link: new ApolloLink((operation) => new Observable((observer) => {
                const parentId = operation.variables.data.location?.id ?? null;
                observer.next({
                    data: {
                        update_archive_location_item: {
                            __typename: 'archive_location',
                            id: 'child-1',
                            location: parentId ? {
                                __typename: 'archive_location',
                                id: parentId,
                                name: 'Museum',
                            } : null,
                        },
                    },
                });
                observer.complete();
            })),
        });
    }

    async function updateCachedParent(client, parent) {
        await client.mutate({
            mutation: UPDATE_LOCATION_PARENT,
            variables: {
                id: 'child-1',
                data: {location: parent ? {id: parent.id} : null},
            },
        });

        return client.readQuery({
            query: LOCATION_PARENT_QUERY,
            variables: {id: 'child-1'},
        }).archive_location_by_id.location;
    }

    it('updates the cached detail query when setting a parent', async () => {
        const client = createClient();
        client.writeQuery({
            query: LOCATION_PARENT_QUERY,
            variables: {id: 'child-1'},
            data: {
                archive_location_by_id: {
                    __typename: 'archive_location',
                    id: 'child-1',
                    name: 'Gallery',
                    status: 'published',
                    slug: 'gallery',
                    description: null,
                    type: 'site',
                    geo: null,
                    location: null,
                },
            },
        });

        assert.deepEqual(await updateCachedParent(client, {id: 'parent-1'}), {
            __typename: 'archive_location',
            id: 'parent-1',
            name: 'Museum',
        });
    });

    it('clears the cached detail query when unsetting a parent', async () => {
        const client = createClient();
        client.writeQuery({
            query: LOCATION_PARENT_QUERY,
            variables: {id: 'child-1'},
            data: {
                archive_location_by_id: {
                    __typename: 'archive_location',
                    id: 'child-1',
                    name: 'Gallery',
                    status: 'published',
                    slug: 'gallery',
                    description: null,
                    type: 'site',
                    geo: null,
                    location: {
                        __typename: 'archive_location',
                        id: 'parent-1',
                        name: 'Museum',
                    },
                },
            },
        });

        assert.equal(await updateCachedParent(client, null), null);
    });
});