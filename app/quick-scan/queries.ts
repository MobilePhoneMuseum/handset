import type {ApolloClient} from '@apollo/client';
import {gql} from '@apollo/client';
import type {TypedDocumentNode} from '@graphql-typed-document-node/core';

export type QuickScanProduct = {
    id: string;
    status: string | null;
    imei: string | null;
    description: string | null;
    location: {
        id: string;
        name: string | null;
        slug: string | null;
        type: string | null;
    } | null;
    model_id: {
        id: string;
        name: string | null;
        display_name: string | null;
        brand_id: {
            id: string;
            name: string | null;
        } | null;
    } | null;
};

export const QUICK_SCAN_PRODUCT_BY_ID = gql(`
    query QuickScanProductById($id: ID!) {
        product_by_id(id: $id) {
            id
            status
            imei
            description
            location {
                id
                name
                slug
                type
            }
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
`) as TypedDocumentNode<{ product_by_id: QuickScanProduct | null }, { id: string }>;

export const QUICK_SCAN_PRODUCT_BY_IMEI = gql(`
    query QuickScanProductByImei($imei: String!) {
        product(filter: {imei: {_eq: $imei}}, limit: 1) {
            id
            status
            imei
            description
            location {
                id
                name
                slug
                type
            }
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
`) as TypedDocumentNode<{ product: QuickScanProduct[] }, { imei: string }>;

export type ProductLookup = { id: string } | { imei: string };

export async function lookupScannedProduct(client: ApolloClient, lookup: ProductLookup): Promise<QuickScanProduct | null> {
    if ('id' in lookup) {
        const result = await client.query({
            query: QUICK_SCAN_PRODUCT_BY_ID,
            variables: {id: lookup.id},
            fetchPolicy: 'network-only',
        });
        return result.data?.product_by_id ?? null;
    }

    const result = await client.query({
        query: QUICK_SCAN_PRODUCT_BY_IMEI,
        variables: {imei: lookup.imei},
        fetchPolicy: 'network-only',
    });
    return result.data?.product?.[0] ?? null;
}
