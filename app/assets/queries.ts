import type {ApolloClient} from '@apollo/client';
import {parse} from 'graphql';
import type {TypedDocumentNode} from '@graphql-typed-document-node/core';
import type {Asset_Filter, Create_Asset_Input} from '@/types/gql/schema';
import type {Product_Filter} from '@/types/gql/graphql';

export type AssetDetails = {
    id: string;
    name: string | null;
    type: string | null;
    serial: string | null;
    description: string | null;
    lifecycle: string | null;
    is_museum_article: boolean | null;
    location: {
        id: string;
        name: string | null;
        slug: string | null;
        type: string | null;
    } | null;
    product: {
        id: string;
        imei: string | null;
        model_id: {
            id: string;
            name: string | null;
            display_name: string | null;
            brand_id: {
                id: string;
                name: string | null;
            } | null;
        } | null;
    } | null;
    reference_photo: {
        id: string;
    } | null;
};

// Shared selection, spliced into untagged strings so GraphQL Codegen does not try to pluck the interpolated documents.
const ASSET_FIELDS = `
    id
    name
    type
    serial
    description
    lifecycle
    is_museum_article
    location {
        id
        name
        slug
        type
    }
    product {
        id
        imei
        model_id {
            id
            name
            display_name
            brand_id {
                id
                name
            }
        }
    }
    reference_photo {
        id
    }
`;

export const ASSET_BY_ID = parse(`
    query AssetById($id: ID!) {
        asset_by_id(id: $id) {
            ${ASSET_FIELDS}
        }
    }
`) as TypedDocumentNode<{ asset_by_id: AssetDetails | null }, { id: string }>;

export type AssetsQueryVariables = {
    limit?: number;
    page?: number;
    filter?: Asset_Filter;
    sort?: string[];
};

export const ASSETS_QUERY = parse(`
    query QueryAssets($limit: Int, $page: Int, $filter: asset_filter, $sort: [String]) {
        asset(limit: $limit, page: $page, filter: $filter, sort: $sort) {
            ${ASSET_FIELDS}
        }
        asset_aggregated(filter: $filter) {
            count {
                id
            }
        }
    }
`) as TypedDocumentNode<{
    asset: AssetDetails[];
    asset_aggregated: Array<{ count: { id: number | null } | null }>;
}, AssetsQueryVariables>;

export const LOCATION_ASSETS_QUERY = parse(`
    query QueryLocationAssets($id: ID!, $limit: Int, $page: Int, $sort: [String]) {
        archive_location_by_id(id: $id) {
            id
            assets(limit: $limit, page: $page, sort: $sort) {
                ${ASSET_FIELDS}
            }
            assets_func {
                count
            }
        }
    }
`) as TypedDocumentNode<{
    archive_location_by_id: {
        id: string;
        assets: Array<AssetDetails | null> | null;
        assets_func: { count: number | null } | null;
    } | null;
}, { id: string; limit?: number; page?: number; sort?: string[] }>;

export const CREATE_ASSET = parse(`
    mutation CreateAsset($data: create_asset_input!) {
        create_asset_item(data: $data) {
            ${ASSET_FIELDS}
        }
    }
`) as TypedDocumentNode<{ create_asset_item: AssetDetails | null }, { data: Create_Asset_Input }>;

export async function lookupAssetById(client: ApolloClient, id: string): Promise<AssetDetails | null> {
    const result = await client.query({
        query: ASSET_BY_ID,
        variables: {id},
        fetchPolicy: 'network-only',
    });
    return result.data?.asset_by_id ?? null;
}

export function getAssetTitle(asset: Pick<AssetDetails, 'id' | 'name'>): string {
    return asset.name?.trim() || `Asset ${asset.id}`;
}

export type DuplicateAssetLookup = Pick<AssetDetails, 'id' | 'name' | 'type' | 'serial'>;

export const LOOKUP_ASSET_BY_SERIAL = parse(`
    query LookupAssetBySerial($serial: String!) {
        asset(filter: {serial: {_eq: $serial}}, limit: 1) {
            id
            name
            type
            serial
        }
    }
`) as TypedDocumentNode<{ asset: DuplicateAssetLookup[] }, { serial: string }>;

export type ProductSelectItem = NonNullable<AssetDetails['product']>;

export const SEARCH_PRODUCTS_FOR_ASSET = parse(`
    query SearchProductsForAsset($filter: product_filter, $limit: Int) {
        product(filter: $filter, limit: $limit, sort: ["-id"]) {
            id
            imei
            model_id {
                id
                name
                display_name
                brand_id {
                    id
                    name
                }
            }
        }
    }
`) as TypedDocumentNode<{ product: ProductSelectItem[] }, { filter?: Product_Filter; limit?: number }>;
