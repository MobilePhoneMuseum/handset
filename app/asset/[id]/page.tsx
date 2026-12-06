'use client';

import React from 'react';
import Link from 'next/link';
import {useParams} from 'next/navigation';
import {useQuery} from '@apollo/client/react';
import PageHeadbar from '@/components/page-headbar';
import {HugeiconsIcon} from '@hugeicons/react';
import {Location08Icon, PackageIcon} from '@hugeicons/core-free-icons';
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
import {RecordActionsMenu} from '@/components/record-actions-menu';
import {ChangeAssetLocationDialog} from '@/components/assets/change-asset-location-dialog';
import {asset_slug} from '@/lib/location-slug';
import {assetLabelTemplate} from '@/lib/printer/label-templates';
import {QueryError} from '@/components/query-error';
import {SummaryCardSkeleton} from '@/components/summary-card-skeleton';
import {useDocumentTitle} from '@/hooks/use-document-title';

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

    return (
        <>
            <RecordActionsMenu
                item={asset}
                uri={asset_slug + encodeURIComponent(asset.id)}
                template={assetLabelTemplate}
                quickTagCount={2}
                modify={{label: 'Location', icon: Location08Icon, onSelect: () => setChangeLocationOpen(true)}}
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
