import {gql} from '@apollo/client';
import type {TypedDocumentNode} from '@graphql-typed-document-node/core';
import type {Update_Product_Input} from '@/types/gql/schema';

type ChangeProductLocationMutation = {
    update_product_item: {
        __typename?: 'product';
        id: string;
        location: {
            __typename?: 'archive_location';
            id: string;
            name: string | null;
            slug: string | null;
            type: string | null;
        } | null;
    } | null;
};

type ChangeProductLocationMutationVariables = {
    id: string;
    data: Update_Product_Input;
};

export const CHANGE_PRODUCT_LOCATION = gql(`
    mutation ChangeProductLocation($id: ID!, $data: update_product_input!) {
        update_product_item(id: $id, data: $data) {
            id
            location {
                id
                name
                slug
                type
            }
        }
    }
`) as TypedDocumentNode<ChangeProductLocationMutation, ChangeProductLocationMutationVariables>;

type ChangeProductLocationsMutation = {
    update_product_items: Array<{ id: string }>;
};

type ChangeProductLocationsMutationVariables = {
    ids: string[];
    data: Update_Product_Input;
};

export const CHANGE_PRODUCT_LOCATIONS = gql(`
    mutation ChangeProductLocations($ids: [ID]!, $data: update_product_input!) {
        update_product_items(ids: $ids, data: $data) {
            id
        }
    }
`) as TypedDocumentNode<ChangeProductLocationsMutation, ChangeProductLocationsMutationVariables>;