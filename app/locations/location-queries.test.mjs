import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {print} from 'graphql';
import {ApolloClient, ApolloLink, InMemoryCache, Observable} from '@apollo/client';
import {UPDATE_LOCATION_PARENT} from './new/queries.ts';
import {
    checkLocationParent,
    LOCATION_PARENT_QUERY,
    LOCATION_PRODUCTS_QUERY,
    lookupLocationById
} from './location-queries.ts';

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

describe('checkLocationParent', () => {
    // Room 1 (room) contains Shelf B (shelf); Building (building) is a separate root.
    const tree = {
        room: {id: 'room', name: 'Room 1', location: null},
        shelf: {id: 'shelf', name: 'Shelf B', location: {id: 'room', name: 'Room 1'}},
        building: {id: 'building', name: 'Building', location: null},
        loopA: {id: 'loopA', name: 'Loop A', location: {id: 'loopB', name: 'Loop B'}},
        loopB: {id: 'loopB', name: 'Loop B', location: {id: 'loopA', name: 'Loop A'}},
        orphan: {id: 'orphan', name: 'Orphan', location: {id: 'gone', name: 'Gone'}},
    };
    const fetchLocation = async (id) => tree[id] ?? null;

    it('accepts a parent outside the location', async () => {
        assert.deepEqual(await checkLocationParent('shelf', 'building', fetchLocation), {
            ok: true,
            parent: tree.building
        });
    });

    it('rejects missing parents, the location itself, and descendants', async () => {
        assert.match((await checkLocationParent('shelf', 'nope', fetchLocation)).error, /No accessible location/);
        assert.match((await checkLocationParent('shelf', 'shelf', fetchLocation)).error, /cannot be its own parent/);
        assert.match((await checkLocationParent('room', 'shelf', fetchLocation)).error, /already inside the location being updated/);
    });

    it('rejects parents whose hierarchy is cyclic or incomplete', async () => {
        assert.match((await checkLocationParent('shelf', 'loopA', fetchLocation)).error, /Unable to verify the full parent hierarchy/);
        assert.match((await checkLocationParent('shelf', 'orphan', fetchLocation)).error, /Unable to verify the full parent hierarchy/);
    });

    it('leaves lookup failures for the caller to report', async () => {
        await assert.rejects(
            checkLocationParent('shelf', 'building', async () => {
                throw new Error('403 Forbidden');
            }),
            /403 Forbidden/,
        );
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