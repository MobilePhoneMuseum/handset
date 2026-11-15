import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {LOCATION_PARENT_QUERY, lookupLocationById} from './location-queries.ts';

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