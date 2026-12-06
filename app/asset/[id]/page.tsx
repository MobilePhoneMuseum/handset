'use client';

import React from 'react';
import Link from 'next/link';
import {useParams} from 'next/navigation';
import {useQuery} from '@apollo/client/react';
import PageHeadbar from '@/components/page-headbar';
import {HugeiconsIcon} from '@hugeicons/react';
import {ClipboardCopyIcon, Location08Icon, Menu01Icon, PackageIcon, PrinterIcon} from '@hugeicons/core-free-icons';
import {ASSET_BY_ID, type AssetDetails, getAssetTitle} from '@/app/assets/queries';
import {AssetSummaryCard} from '@/components/assets/asset-summary-card';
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
import {ChangeAssetLocationDialog} from '@/components/assets/change-asset-location-dialog';
import {asset_slug} from '@/lib/location-slug';
import {usePrinter} from '@/hooks/use-printer';
import {toast} from '@/components/ui/toast';
import {assetLabelTemplate} from '@/lib/printer/label-templates';
import {LabelPreviewDialog} from '@/components/printer/label-preview-dialog';
import {copyToClipboard} from '@/lib/clipboard';
import type {Notify} from '@/lib/notify';
import {quickPrintLabel} from '@/lib/printer/quick-print';
import {QueryError} from '@/components/query-error';
import {SummaryCardSkeleton} from '@/components/summary-card-skeleton';
import {useDocumentTitle} from '@/hooks/use-document-title';

const notify: Notify = (notification) => toast.add(notification);

export default function AssetPage() {
    const params = useParams<{ id: string }>();
    const assetId = params.id;

    const assetQuery = useQuery(ASSET_BY_ID, {
        variables: {id: assetId},
    });
    const asset = assetQuery.data?.asset_by_id;
    const assetMissing = Boolean(assetId && !assetQuery.loading && !assetQuery.error && !asset);
    const assetTitle = asset ? getAssetTitle(asset) : undefined;
    useDocumentTitle(assetTitle);

    return (
        <>
            <PageHeadbar
                title={assetTitle ? `Asset - ${assetTitle}` : 'Asset'}
                icon={<HugeiconsIcon icon={PackageIcon}/>}
            >
                {asset && <AssetPageActions key={asset.id} asset={asset}/>}
            </PageHeadbar>

            <main className="space-y-6 p-4">
                <Breadcrumb>
                    <BreadcrumbList>
                        <BreadcrumbItem>
                            <BreadcrumbLink render={<Link href="/assets"/>}>Assets</BreadcrumbLink>
                        </BreadcrumbItem>
                        <BreadcrumbSeparator/>
                        <BreadcrumbItem>
                            <BreadcrumbPage>
                                {assetTitle ?? (assetQuery.loading ? 'Loading asset...' : 'Asset unavailable')}
                            </BreadcrumbPage>
                        </BreadcrumbItem>
                    </BreadcrumbList>
                </Breadcrumb>

                {assetQuery.loading && !asset && <SummaryCardSkeleton label="Loading asset"/>}
                {assetQuery.error && (
                    <QueryError subject="this asset" error={assetQuery.error} onRetry={() => assetQuery.refetch()}/>
                )}
                {assetMissing && (
                    <div role="alert" className="space-y-2 text-sm text-destructive">
                        <p>This asset is missing or you do not have permission to view it.</p>
                        <Link href="/assets" className="text-primary underline">Return to assets</Link>
                    </div>
                )}

                {asset && <AssetSummaryCard asset={asset}/>}
            </main>
        </>
    );
}

function AssetPageActions({asset}: { asset: AssetDetails }) {
    const [changeLocationOpen, setChangeLocationOpen] = React.useState(false);
    const [previewOpen, setPreviewOpen] = React.useState(false);
    const printer = usePrinter();

    const handleQuickPrint = () => quickPrintLabel(printer, asset, assetLabelTemplate, 2, notify);
    const handleCopyUri = () => copyToClipboard(asset_slug + encodeURIComponent(asset.id), notify);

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
                item={asset}
                template={assetLabelTemplate}
                open={previewOpen}
                onOpenChange={setPreviewOpen}
            />
            <ChangeAssetLocationDialog
                key={asset.id}
                assetId={asset.id}
                currentLocation={asset.location}
                open={changeLocationOpen}
                onOpenChange={setChangeLocationOpen}
            />
        </>
    );
}
