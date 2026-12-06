'use client';

import React from 'react';
import Link from 'next/link';
import {useParams} from 'next/navigation';
import {useQuery} from '@apollo/client/react';
import PageHeadbar from '@/components/page-headbar';
import {HugeiconsIcon} from '@hugeicons/react';
import {ClipboardCopyIcon, FlipPhoneIcon, Location08Icon, Menu01Icon, PrinterIcon} from '@hugeicons/core-free-icons';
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
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {Button} from '@/components/ui/button';
import {ChangeProductLocationDialog} from '@/components/products/change-product-location-dialog';
import {product_slug} from '@/lib/location-slug';
import {usePrinter} from '@/hooks/use-printer';
import {toast} from '@/components/ui/toast';
import {productLabelTemplate} from '@/lib/printer/label-templates';
import {LabelPreviewDialog} from '@/components/printer/label-preview-dialog';
import {copyToClipboard} from '@/lib/clipboard';
import type {Notify} from '@/lib/notify';
import {quickPrintLabel} from '@/lib/printer/quick-print';
import {QueryError} from '@/components/query-error';
import {SummaryCardSkeleton} from '@/components/summary-card-skeleton';
import {useDocumentTitle} from '@/hooks/use-document-title';
import {ProductAssetsSection} from '@/components/assets/asset-sections';

const notify: Notify = (notification) => toast.add(notification);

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
    const [previewOpen, setPreviewOpen] = React.useState(false);
    const printer = usePrinter();

    const handleQuickPrint = () => quickPrintLabel(printer, product, productLabelTemplate, 2, notify);
    const handleCopyUri = () => copyToClipboard(product_slug + encodeURIComponent(product.id), notify);

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger
                    render={<Button variant="outline"><HugeiconsIcon icon={Menu01Icon}/> Actions...</Button>}
                />
                <DropdownMenuContent>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Copy</DropdownMenuLabel>
                        <DropdownMenuItem onClick={handleCopyUri}>
                            <HugeiconsIcon icon={ClipboardCopyIcon}/> Copy URI
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Quick Modify</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => setChangeLocationOpen(true)}>
                            <HugeiconsIcon icon={Location08Icon} data-icon="inline-start"/> Location
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Print</DropdownMenuLabel>
                        <DropdownMenuItem onClick={handleQuickPrint}>
                            <HugeiconsIcon icon={PrinterIcon}/> Quick Tag (print 2 labels)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setPreviewOpen(true)}>
                            <HugeiconsIcon icon={PrinterIcon}/> Preview &amp; Print...
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                </DropdownMenuContent>
            </DropdownMenu>
            <LabelPreviewDialog
                item={product}
                template={productLabelTemplate}
                open={previewOpen}
                onOpenChange={setPreviewOpen}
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
