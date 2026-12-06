'use client';

import React from 'react';
import Link from 'next/link';
import {useParams} from 'next/navigation';
import {useQuery} from '@apollo/client/react';
import PageHeadbar from '@/components/page-headbar';
import {HugeiconsIcon} from '@hugeicons/react';
import {FlipPhoneIcon, Location08Icon} from '@hugeicons/core-free-icons';
import {QUICK_SCAN_PRODUCT_BY_ID, type QuickScanProduct} from '@/app/quick-scan/queries';
import {getProductTitle, ProductSummaryCard} from '@/components/products/product-summary-card';
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import {RecordActionsMenu} from '@/components/record-actions-menu';
import {ChangeProductLocationDialog} from '@/components/products/change-product-location-dialog';
import {product_slug} from '@/lib/location-slug';
import {productLabelTemplate} from '@/lib/printer/label-templates';
import {QueryError} from '@/components/query-error';
import {SummaryCardSkeleton} from '@/components/summary-card-skeleton';
import {useDocumentTitle} from '@/hooks/use-document-title';
import {ProductAssetsSection} from '@/components/assets/asset-sections';

export default function ProductPage() {
    const params = useParams<{ id: string }>();
    const productId = params.id;

    const productQuery = useQuery(QUICK_SCAN_PRODUCT_BY_ID, {
        variables: {id: productId},
    });
    const product = productQuery.data?.product_by_id;
    const productMissing = Boolean(productId && !productQuery.loading && !productQuery.error && !product);
    const productTitle = product ? getProductTitle(product) : undefined;
    useDocumentTitle(productTitle);

    return (
        <>
            <PageHeadbar
                title={productTitle ? `Product - ${productTitle}` : 'Product'}
                icon={<HugeiconsIcon icon={FlipPhoneIcon}/>}
            >
                {product && <ProductPageActions key={product.id} product={product}/>}
            </PageHeadbar>

            <main className="space-y-6 p-4">
                <Breadcrumb>
                    <BreadcrumbList>
                        <BreadcrumbItem>
                            <BreadcrumbLink render={<Link href="/products"/>}>Products</BreadcrumbLink>
                        </BreadcrumbItem>
                        <BreadcrumbSeparator/>
                        <BreadcrumbItem>
                            <BreadcrumbPage>
                                {productTitle ?? (productQuery.loading ? 'Loading product...' : 'Product unavailable')}
                            </BreadcrumbPage>
                        </BreadcrumbItem>
                    </BreadcrumbList>
                </Breadcrumb>

                {productQuery.loading && !product && <SummaryCardSkeleton label="Loading product"/>}
                {productQuery.error && (
                    <QueryError subject="this product" error={productQuery.error}
                                onRetry={() => productQuery.refetch()}/>
                )}
                {productMissing && (
                    <div role="alert" className="space-y-2 text-sm text-destructive">
                        <p>This product is missing or you do not have permission to view it.</p>
                        <Link href="/products" className="text-primary underline">Return to products</Link>
                    </div>
                )}

                {product && <ProductSummaryCard product={product}/>}
                {product && <ProductAssetsSection key={product.id} productId={product.id}/>}
            </main>
        </>
    );
}

function ProductPageActions({product}: { product: QuickScanProduct }) {
    const [changeLocationOpen, setChangeLocationOpen] = React.useState(false);

    return (
        <>
            <RecordActionsMenu
                item={product}
                uri={product_slug + encodeURIComponent(product.id)}
                template={productLabelTemplate}
                quickTagCount={2}
                modify={{label: 'Location', icon: Location08Icon, onSelect: () => setChangeLocationOpen(true)}}
            />
            <ChangeProductLocationDialog
                key={product.id}
                productId={product.id}
                currentLocation={product.location}
                open={changeLocationOpen}
                onOpenChange={setChangeLocationOpen}
            />
        </>
    );
}
