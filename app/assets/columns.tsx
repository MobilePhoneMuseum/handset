'use client';

import React, {useState} from 'react';
import Link from 'next/link';
import {createColumnHelper} from '@tanstack/react-table';
import {DataTableFeatures} from '@/components/data-table-features';
import {HugeiconsIcon} from '@hugeicons/react';
import {ClipboardCopy, Location08Icon, MoreHorizontalIcon, PrinterIcon,} from '@hugeicons/core-free-icons';
import {DataTableColumnHeader} from '@/components/data-table-column-header';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {Button} from '@/components/ui/button';
import {Checkbox} from '@/components/ui/checkbox';
import {usePrinter} from '@/hooks/use-printer';
import {toast} from '@/components/ui/toast';
import {LabelPreviewDialog} from '@/components/printer/label-preview-dialog';
import {ChangeAssetLocationDialog} from '@/components/assets/change-asset-location-dialog';
import {AssetLifecycleBadge} from '@/components/assets/asset-lifecycle-badge';
import {getProductTitle} from '@/components/products/product-summary-card';
import {assetLabelTemplate} from '@/lib/printer/label-templates';
import {copyToClipboard} from '@/lib/clipboard';
import type {Notify} from '@/lib/notify';
import {quickPrintLabel} from '@/lib/printer/quick-print';
import {asset_slug} from '@/lib/location-slug';
import type {AssetDetails} from '@/app/assets/queries';
import {linkClassName} from '@/lib/link-style';

export type Asset = AssetDetails;

const columnHelper = createColumnHelper<DataTableFeatures, Asset>();

const notify: Notify = (notification) => toast.add(notification);

/** Names a row for screen readers: what it is, with its ID, as the model or name can repeat. */
function getRowLabel(asset: Asset): string {
    return asset.name ? `${asset.name} (${asset.id})` : `Asset ${asset.id}`;
}


function AssetRowActions({asset}: { asset: Asset }) {
    const printer = usePrinter();
    const [previewOpen, setPreviewOpen] = useState(false);
    const [changeLocationOpen, setChangeLocationOpen] = useState(false);

    const handleQuickPrint = () => quickPrintLabel(printer, asset, assetLabelTemplate, 2, notify);
    const handleCopyUri = () => copyToClipboard(asset_slug + encodeURIComponent(asset.id), notify);

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger
                    render={
                        <Button variant="ghost" className="h-8 w-8 p-0 pointer-coarse:h-10 pointer-coarse:w-10">
                            <span className="sr-only">Actions for {getRowLabel(asset)}</span>
                            <HugeiconsIcon icon={MoreHorizontalIcon} className="h-4 w-4"/>
                        </Button>
                    }
                />
                <DropdownMenuContent>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Copy</DropdownMenuLabel>
                        <DropdownMenuItem onClick={handleCopyUri}>
                            <HugeiconsIcon icon={ClipboardCopy}/> Copy URI
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Quick Modify</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => setChangeLocationOpen(true)}>
                            <HugeiconsIcon icon={Location08Icon}/> Location
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Print</DropdownMenuLabel>
                        <DropdownMenuItem onClick={handleQuickPrint} disabled={printer.isPrinting}>
                            <HugeiconsIcon icon={PrinterIcon}/> Quick Tag (print 2 labels)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setPreviewOpen(true)}>
                            <HugeiconsIcon icon={PrinterIcon}/> Preview & Print...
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
                assetId={asset.id}
                currentLocation={asset.location}
                open={changeLocationOpen}
                onOpenChange={setChangeLocationOpen}
            />
        </>
    );
}

export const columns = columnHelper.columns([
    columnHelper.display({
        id: 'select',
        header: ({table}) => (
            <Checkbox
                checked={table.getIsAllPageRowsSelected()}
                indeterminate={table.getIsSomePageRowsSelected()}
                onCheckedChange={(checked) => table.toggleAllPageRowsSelected(checked)}
                aria-label="Select all on this page"
            />
        ),
        cell: ({row}) => (
            <Checkbox
                checked={row.getIsSelected()}
                onCheckedChange={(checked) => row.toggleSelected(checked)}
                aria-label={`Select ${getRowLabel(row.original)}`}
            />
        ),
        enableSorting: false,
        enableHiding: false,
        meta: {card: 'select'},
    }),
    columnHelper.accessor('id', {
        header: ({column}) => <DataTableColumnHeader column={column} title="ID"/>,
        cell: ({row}) => (
            <div className="flex items-center">
                <Link
                    href={`/asset/${encodeURIComponent(row.original.id)}`}
                    className={`font-medium ${linkClassName}`}
                >
                    <span className="font-mono text-xs text-muted-foreground hidden 2xl:inline">
                        {asset_slug}
                    </span>
                    <span className="font-mono">
                        {row.original.id}
                    </span>
                </Link>
            </div>
        ),
        meta: {label: 'ID', card: 'subtitle'},
    }),
    columnHelper.accessor('name', {
        header: ({column}) => <DataTableColumnHeader column={column} title="Name"/>,
        cell: ({row}) => (
            <span className="block max-w-40 truncate font-medium sm:max-w-60 lg:max-w-75"
                  title={row.original.name || undefined}>
                {row.original.name || '—'}
            </span>
        ),
        meta: {label: 'Name', card: 'title'},
    }),
    columnHelper.accessor('type', {
        header: ({column}) => <DataTableColumnHeader column={column} title="Type"/>,
        cell: ({row}) => row.original.type || '—',
        meta: {hidePriority: 1, label: 'Type', card: 'field'},
    }),
    columnHelper.accessor('serial', {
        header: ({column}) => <DataTableColumnHeader column={column} title="Serial"/>,
        cell: ({row}) => (
            <span className="block max-w-48 truncate font-mono" title={row.original.serial || undefined}>
                {row.original.serial}
            </span>
        ),
        meta: {hidePriority: 2, label: 'Serial', card: 'field'},
    }),
    columnHelper.accessor((row) => row.location?.name, {
        id: 'location',
        header: ({column}) => <DataTableColumnHeader column={column} title="Location"/>,
        cell: ({row}) => {
            const location = row.original.location;
            if (!location) return <span>—</span>;
            return (
                <Link
                    href={`/location/${encodeURIComponent(location.id)}`}
                    className={`block max-w-32 truncate sm:max-w-48 ${linkClassName}`}
                    title={location.name || undefined}
                >
                    {location.name || 'Unnamed location'}
                </Link>
            );
        },
        meta: {hidePriority: 4, label: 'Location', card: 'field'},
    }),
    columnHelper.accessor((row) => row.product?.id, {
        id: 'product',
        header: 'Product',
        enableSorting: false,
        cell: ({row}) => {
            const product = row.original.product;
            if (!product) return <span>—</span>;
            const title = getProductTitle(product);
            return (
                <Link
                    href={`/product/${encodeURIComponent(product.id)}`}
                    className={`block max-w-48 truncate ${linkClassName}`}
                    title={title}
                >
                    {title}
                </Link>
            );
        },
        meta: {hidePriority: 3, label: 'Product', card: 'field'},
    }),
    columnHelper.accessor('lifecycle', {
        header: ({column}) => <DataTableColumnHeader column={column} title="Lifecycle"/>,
        cell: ({row}) => <AssetLifecycleBadge lifecycle={row.original.lifecycle}/>,
        meta: {label: 'Lifecycle', card: 'badge'},
    }),
    {
        id: 'actions',
        cell: ({row}) => <AssetRowActions asset={row.original}/>,
        meta: {card: 'actions'},
    },
]);
