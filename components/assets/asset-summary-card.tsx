import React from 'react';
import Link from 'next/link';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {DetailField} from '@/components/detail-field';
import {AssetLifecycleBadge} from '@/components/assets/asset-lifecycle-badge';
import {type AssetDetails, getAssetTitle} from '@/app/assets/queries';
import {asset_slug} from '@/lib/location-slug';

export function getLinkedProductTitle(product: NonNullable<AssetDetails['product']>): string {
    const brand = product.model_id?.brand_id?.name;
    const model = product.model_id?.display_name || product.model_id?.name;
    return [brand, model].filter(Boolean).join(' ') || `Product ${product.id}`;
}

export function AssetSummaryCard({asset}: { asset: AssetDetails }) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>{getAssetTitle(asset)}</CardTitle>
            </CardHeader>
            <CardContent>
                <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                    <DetailField label="URI" className="min-w-0 font-mono text-base sm:text-xl">
                        {asset_slug + encodeURIComponent(asset.id)}
                    </DetailField>
                    <DetailField label="Serial"
                                 className="min-w-0 font-mono text-base sm:text-xl">{asset.serial || '—'}</DetailField>
                    <DetailField label="Type">{asset.type || '—'}</DetailField>
                    <DetailField label="Lifecycle">
                        <AssetLifecycleBadge lifecycle={asset.lifecycle}/>
                    </DetailField>
                    <DetailField label="Location">
                        {asset.location ? (
                            <Link
                                href={`/location/${encodeURIComponent(asset.location.id)}`}
                                className="text-primary underline-offset-4 hover:underline"
                            >
                                {asset.location.name || `Unnamed location (${asset.location.id})`}
                            </Link>
                        ) : 'No location'}
                    </DetailField>
                    <DetailField label="Linked Product">
                        {asset.product ? (
                            <Link
                                href={`/product/${encodeURIComponent(asset.product.id)}`}
                                className="text-primary underline-offset-4 hover:underline"
                            >
                                {getLinkedProductTitle(asset.product)}
                            </Link>
                        ) : 'None'}
                    </DetailField>
                    <DetailField label="Museum Article">{asset.is_museum_article ? 'Yes' : 'No'}</DetailField>
                    <DetailField label="Description" className="sm:col-span-2">
                        {asset.description || '—'}
                    </DetailField>
                </dl>
            </CardContent>
        </Card>
    );
}
