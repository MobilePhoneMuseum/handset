import React from 'react';
import Link from 'next/link';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {StatusBadge} from '@/components/status-badge';
import type {QuickScanProduct} from '@/app/quick-scan/queries';
import {DetailField} from '@/components/detail-field';
import {product_slug} from '@/lib/location-slug';
import {linkClassName} from '@/lib/link-style';
import {getLocationTitle} from '@/components/locations/location-summary-card';

export function getProductTitle(product: Pick<QuickScanProduct, 'id' | 'model_id'>): string {
    const brand = product.model_id?.brand_id?.name;
    const model = product.model_id?.display_name || product.model_id?.name;
    return [brand, model].filter(Boolean).join(' ') || `Product ${product.id}`;
}

export function ProductSummaryCard({product}: { product: QuickScanProduct }) {
    const title = getProductTitle(product);

    return (
        <Card>
            <CardHeader>
                <CardTitle>{title}</CardTitle>
            </CardHeader>
            <CardContent>
                <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                    <DetailField label="URI" className="min-w-0 font-mono text-base sm:text-xl">
                        {product_slug + encodeURIComponent(product.id)}
                    </DetailField>
                    <DetailField label="IMEI/Serial"
                                 className="min-w-0 font-mono text-base sm:text-xl">{product.imei || '—'}</DetailField>
                    <DetailField label="Status">
                        {product.status ? <StatusBadge status={product.status}/> : '—'}
                    </DetailField>
                    <DetailField label="Location">
                        {product.location ? (
                            <Link href={`/location/${encodeURIComponent(product.location.id)}`}
                                  className={linkClassName}>
                                {getLocationTitle(product.location)}
                            </Link>
                        ) : '—'}
                    </DetailField>
                    <DetailField label="Description" className="sm:col-span-2">
                        {product.description || '—'}
                    </DetailField>
                </dl>
            </CardContent>
        </Card>
    );
}
