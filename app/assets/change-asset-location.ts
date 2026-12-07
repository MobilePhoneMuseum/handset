import {gql} from '@apollo/client';
import type {TypedDocumentNode} from '@graphql-typed-document-node/core';
import type {Update_Asset_Input} from '@/types/gql/schema';

type ChangeAssetLocationMutation = {
    update_asset_item: {
        __typename?: 'asset';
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

type ChangeAssetLocationMutationVariables = {
    id: string;
    data: Update_Asset_Input;
};

export const CHANGE_ASSET_LOCATION = gql(`
    mutation ChangeAssetLocation($id: ID!, $data: update_asset_input!) {
        update_asset_item(id: $id, data: $data) {
            id
            location {
                id
                name
                slug
                type
            }
        }
    }
`) as TypedDocumentNode<ChangeAssetLocationMutation, ChangeAssetLocationMutationVariables>;

type ChangeAssetLocationsMutation = {
    update_asset_items: Array<{ id: string }>;
};

type ChangeAssetLocationsMutationVariables = {
    ids: string[];
    data: Update_Asset_Input;
};

export const CHANGE_ASSET_LOCATIONS = gql(`
    mutation ChangeAssetLocations($ids: [ID]!, $data: update_asset_input!) {
        update_asset_items(ids: $ids, data: $data) {
            id
        }
    }
`) as TypedDocumentNode<ChangeAssetLocationsMutation, ChangeAssetLocationsMutationVariables>;
