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
import {getLinkedProductTitle} from '@/components/assets/asset-summary-card';
import {assetLabelTemplate} from '@/lib/printer/label-templates';
import {copyToClipboard} from '@/lib/clipboard';
import type {Notify} from '@/lib/notify';
import {quickPrintLabel} from '@/lib/printer/quick-print';
import {asset_slug} from '@/lib/location-slug';
import type {AssetDetails} from '@/app/assets/queries';

export type Asset = AssetDetails;

const columnHelper = createColumnHelper<DataTableFeatures, Asset>();

const notify: Notify = (notification) => toast.add(notification);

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
                        <Button variant="ghost" className="h-8 w-8 p-0">
                            <span className="sr-only">Open menu</span>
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
                        <DropdownMenuItem onClick={handleQuickPrint}>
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
                aria-label="Select all"
            />
        ),
        cell: ({row}) => (
            <Checkbox
                checked={row.getIsSelected()}
                onCheckedChange={(checked) => row.toggleSelected(checked)}
                aria-label="Select row"
            />
        ),
        enableSorting: false,
        enableHiding: false,
    }),
    columnHelper.accessor('id', {
        header: ({column}) => <DataTableColumnHeader column={column} title="ID"/>,
        cell: ({row}) => (
            <div className="flex items-center">
                <Link
                    href={`/asset/${encodeURIComponent(row.original.id)}`}
                    className="font-medium underline-offset-4 hover:underline"
                >
                    <span className="font-mono text-xs text-muted-foreground hidden lg:inline">
                        {asset_slug}
                    </span>
                    <span className="font-mono">
                        {row.original.id}
                    </span>
                </Link>
            </div>
        ),
    }),
    columnHelper.accessor('name', {
        header: ({column}) => <DataTableColumnHeader column={column} title="Name"/>,
        cell: ({row}) => <span className="max-w-75 truncate font-medium">{row.original.name || '—'}</span>,
    }),
    columnHelper.accessor('type', {
        header: ({column}) => <DataTableColumnHeader column={column} title="Type"/>,
        cell: ({row}) => row.original.type || '—',
    }),
    columnHelper.accessor('serial', {
        header: 'Serial',
        cell: ({row}) => <span className="font-mono">{row.original.serial}</span>,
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
                    className="text-primary underline-offset-4 hover:underline"
                >
                    {location.name || 'Unnamed location'}
                </Link>
            );
        },
    }),
    columnHelper.accessor((row) => row.product?.id, {
        id: 'product',
        header: 'Product',
        enableSorting: false,
        cell: ({row}) => {
            const product = row.original.product;
            if (!product) return <span>—</span>;
            return (
                <Link
                    href={`/product/${encodeURIComponent(product.id)}`}
                    className="text-primary underline-offset-4 hover:underline"
                >
                    {getLinkedProductTitle(product)}
                </Link>
            );
        },
    }),
    columnHelper.accessor('lifecycle', {
        header: ({column}) => <DataTableColumnHeader column={column} title="Lifecycle"/>,
        cell: ({row}) => <AssetLifecycleBadge lifecycle={row.original.lifecycle}/>,
    }),
    {
        id: 'actions',
        cell: ({row}) => <AssetRowActions asset={row.original}/>,
    },
]);
