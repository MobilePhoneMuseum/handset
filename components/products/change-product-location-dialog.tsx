'use client';

import {useApolloClient, useMutation} from '@apollo/client/react';
import {ChangeItemLocationDialog, type LocationSubject} from '@/components/change-item-location-dialog';
import {CHANGE_PRODUCT_LOCATION, CHANGE_PRODUCT_LOCATIONS} from '@/app/products/change-product-location';
import {invalidateProductCache} from '@/lib/apollo/product-cache';

type ChangeProductLocationDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onLocationChanged?: (location: { id: string; name: string | null }) => void;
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
        updateOne: async (id, locationId) => Boolean((await changeOne({
            variables: {id, data: {location: {id: locationId}}},
        })).data?.update_product_item),
        updateMany: async (ids, locationId) => (await changeMany({
            variables: {ids, data: {location: {id: locationId}}},
        })).data?.update_product_items?.map((item) => item.id) ?? [],
        refresh: (ids) => invalidateProductCache(client, ids),
    };

    return <ChangeItemLocationDialog subject={subject} itemId={productId} itemIds={productIds} {...props}/>;
}
