import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {describe, it} from 'node:test';
import {buildSchema, parse, validate} from 'graphql';

const source = await readFile(new URL('./queries.ts', import.meta.url), 'utf8');
const createLocationMutation = source.match(/export const CREATE_LOCATION = gql`([\s\S]*?)`;/)?.[1];
const updateLocationParentMutation = source.match(/export const UPDATE_LOCATION_PARENT = gql`([\s\S]*?)`;/)?.[1];

const schema = buildSchema(`
    type Query {
        _empty: String
    }

    type Mutation {
        create_archive_location_item(data: create_archive_location_input!): archive_location
        update_archive_location_item(id: ID!, data: update_archive_location_input!): archive_location
    }

    input create_archive_location_input {
        id: ID
        name: String!
        slug: String
        type: String
        description: String
        status: String
        location: create_archive_location_input
    }

    input update_archive_location_input {
        id: ID
        name: String
        location: update_archive_location_input
    }

    type archive_location {
        id: ID
        name: String
        slug: String
        type: String
        description: String
        status: String
        location: archive_location
    }
`);

describe('New Location GraphQL operations', () => {
    it('validates the location creation mutation and requests the created location fields', () => {
        assert.ok(createLocationMutation, 'CREATE_LOCATION mutation should be defined');
        assert.deepEqual(validate(schema, parse(createLocationMutation)), []);
        assert.match(createLocationMutation, /create_archive_location_item\(data: \$data\)/);
        assert.match(createLocationMutation, /location\s*\{\s*id\s+name\s*\}/);
    });

    it('validates the parent update mutation and requests the updated location relationship', () => {
        assert.ok(updateLocationParentMutation, 'UPDATE_LOCATION_PARENT mutation should be defined');
        assert.deepEqual(validate(schema, parse(updateLocationParentMutation)), []);
        assert.match(updateLocationParentMutation, /update_archive_location_item\(id: \$id, data: \$data\)/);
        assert.match(updateLocationParentMutation, /location\s*\{\s*id\s+name\s*\}/);
    });
});