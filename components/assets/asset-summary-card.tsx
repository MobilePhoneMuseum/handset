import React from 'react';
import Link from 'next/link';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {DetailField} from '@/components/detail-field';
import {AssetLifecycleBadge} from '@/components/assets/asset-lifecycle-badge';
import {type AssetDetails, getAssetTitle} from '@/app/assets/queries';
import {asset_slug} from '@/lib/location-slug';
import {linkClassName} from '@/lib/link-style';
import {getProductTitle} from '@/components/products/product-summary-card';
import {getLocationTitle} from '@/components/locations/location-summary-card';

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
                            <Link href={`/location/${encodeURIComponent(asset.location.id)}`} className={linkClassName}>
                                {getLocationTitle(asset.location)}
                            </Link>
                        ) : '—'}
                    </DetailField>
                    <DetailField label="Linked Product">
                        {asset.product ? (
                            <Link href={`/product/${encodeURIComponent(asset.product.id)}`} className={linkClassName}>
                                {getProductTitle(asset.product)}
                            </Link>
                        ) : '—'}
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
