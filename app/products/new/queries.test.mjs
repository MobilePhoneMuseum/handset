import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {describe, it} from 'node:test';
import {buildSchema, parse, validate} from 'graphql';

const source = await readFile(new URL('./queries.ts', import.meta.url), 'utf8');
const createProductMutation = source.match(/export const CREATE_PRODUCT = gql`([\s\S]*?)`;/)?.[1];

const schema = buildSchema(`
    type Query {
        _empty: String
    }

    type Mutation {
        create_product_item(data: create_product_input!): ProductItem
    }

    input create_product_input {
        id: ID
    }

    type ProductItem {
        id: ID
        imei: String
        description: String
        note: String
        status: String
        image_front: String
        model_id: Model
        donor_id: Donor
        location: Location
    }

    type Model {
        id: ID
        name: String
        display_name: String
        slug: String
        brand_id: Brand
    }

    type Brand {
        id: ID
        name: String
    }

    type Location {
        id: ID
        name: String
        slug: String
        type: String
    }

    type Donor {
        id: ID
        name: String
        slug: String
    }
`);

describe('New Product GraphQL operations', () => {
    it('selects only scalar fields for scalar fields in the create product response', () => {
        assert.ok(createProductMutation, 'CREATE_PRODUCT mutation should be defined');

        assert.deepEqual(validate(schema, parse(createProductMutation)), []);
    });
});