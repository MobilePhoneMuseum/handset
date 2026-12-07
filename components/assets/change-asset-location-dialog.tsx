'use client';

import {useApolloClient, useMutation} from '@apollo/client/react';
import {
    ChangeItemLocationDialog,
    type LocationSubject,
    type LocationSummary
} from '@/components/change-item-location-dialog';
import {CHANGE_ASSET_LOCATION, CHANGE_ASSET_LOCATIONS} from '@/app/assets/change-asset-location';
import {invalidateAssetCache} from '@/lib/apollo/asset-cache';

type ChangeAssetLocationDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onLocationChanged?: (location: LocationSummary) => void;
} & (
    | { assetId: string; currentLocation: { id: string; name: string | null } | null; assetIds?: never }
    | { assetIds: string[]; assetId?: never; currentLocation?: never }
    );

export function ChangeAssetLocationDialog({assetId, assetIds, ...props}: ChangeAssetLocationDialogProps) {
    const client = useApolloClient();
    const [changeOne] = useMutation(CHANGE_ASSET_LOCATION);
    const [changeMany] = useMutation(CHANGE_ASSET_LOCATIONS);
    const subject: LocationSubject = {
        noun: 'asset',
        listName: 'Assets',
        updateOne: async (id, location) => Boolean((await changeOne({
            variables: {id, data: {location: {id: location.id}}},
            // Shows the new location on the cached asset at once; Apollo rolls it back if the save fails.
            optimisticResponse: {
                update_asset_item: {
                    __typename: 'asset',
                    id,
                    location: {__typename: 'archive_location', ...location},
                },
            },
        })).data?.update_asset_item),
        updateMany: async (ids, locationId) => (await changeMany({
            variables: {ids, data: {location: {id: locationId}}},
        })).data?.update_asset_items?.map((item) => item.id) ?? [],
        refresh: (ids) => invalidateAssetCache(client, ids),
    };

    return <ChangeItemLocationDialog subject={subject} itemId={assetId} itemIds={assetIds} {...props}/>;
}
