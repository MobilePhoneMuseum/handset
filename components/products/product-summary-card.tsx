import React from 'react';
import Link from 'next/link';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {StatusBadge} from '@/components/status-badge';
import type {QuickScanProduct} from '@/app/quick-scan/queries';
import {shortUrlHost} from '@/lib/location-slug';

export function getProductTitle(product: QuickScanProduct): string {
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
                <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                    <DetailField label="URI" className="font-mono text-xl">
                        {`${shortUrlHost}/pr/${encodeURIComponent(product.id)}`}
                    </DetailField>
                    <DetailField label="IMEI/Serial" className="font-mono text-xl">{product.imei || '—'}</DetailField>
                    <DetailField label="Status">
                        {product.status ? <StatusBadge status={product.status}/> : '—'}
                    </DetailField>
                    <DetailField label="Location">
                        {product.location ? (
                            <Link
                                href={`/location/${encodeURIComponent(product.location.id)}`}
                                className="text-primary underline-offset-4 hover:underline"
                            >
                                {product.location.name || `Unnamed location (${product.location.id})`}
                            </Link>
                        ) : 'No location'}
                    </DetailField>
                    <DetailField label="Description" className="sm:col-span-2">
                        {product.description || '—'}
                    </DetailField>
                </dl>
            </CardContent>
        </Card>
    );
}

function DetailField({
                         label,
                         className,
                         children,
                     }: {
    label: string;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <div className={className}>
            <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
            <dd className="mt-1 break-words">{children}</dd>
        </div>
    );
}
