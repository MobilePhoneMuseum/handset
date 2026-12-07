'use client';

import {useApolloClient, useMutation} from '@apollo/client/react';
import {
    ChangeItemLocationDialog,
    type LocationSubject,
    type LocationSummary
} from '@/components/change-item-location-dialog';
import {CHANGE_PRODUCT_LOCATION, CHANGE_PRODUCT_LOCATIONS} from '@/app/products/change-product-location';
import {invalidateProductCache} from '@/lib/apollo/product-cache';

type ChangeProductLocationDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onLocationChanged?: (location: LocationSummary) => void;
} & (
    | { productId: string; currentLocation: { id: string; name: string | null } | null; productIds?: never }
    | { productIds: string[]; productId?: never; currentLocation?: never }
    );

export function ChangeProductLocationDialog({productId, productIds, ...props}: ChangeProductLocationDialogProps) {
    const client = useApolloClient();
    const [changeOne] = useMutation(CHANGE_PRODUCT_LOCATION);
    const [changeMany] = useMutation(CHANGE_PRODUCT_LOCATIONS);
    const subject: LocationSubject = {
        noun: 'product',
        listName: 'Products',
        updateOne: async (id, location) => Boolean((await changeOne({
            variables: {id, data: {location: {id: location.id}}},
            // Shows the new location on the cached product at once; Apollo rolls it back if the save fails.
            optimisticResponse: {
                update_product_item: {
                    __typename: 'product',
                    id,
                    location: {__typename: 'archive_location', ...location},
                },
            },
        })).data?.update_product_item),
        updateMany: async (ids, locationId) => (await changeMany({
            variables: {ids, data: {location: {id: locationId}}},
        })).data?.update_product_items?.map((item) => item.id) ?? [],
        refresh: (ids) => invalidateProductCache(client, ids),
    };

    return <ChangeItemLocationDialog subject={subject} itemId={productId} itemIds={productIds} {...props}/>;
}
