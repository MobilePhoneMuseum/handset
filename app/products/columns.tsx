'use client';

import React, {useState} from 'react';
import {createColumnHelper} from '@tanstack/react-table';
import {DataTableFeatures} from '@/components/data-table-features';
import {StatusBadge} from '@/components/status-badge';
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
import type {QueryProductsQuery} from '@/types/gql/graphql';
import {usePrinter} from '@/hooks/use-printer';
import {toast} from '@/components/ui/toast';
import {LabelPreviewDialog} from '@/components/printer/label-preview-dialog';
import {ChangeProductLocationDialog} from '@/components/products/change-product-location-dialog';
import {productLabelTemplate} from '@/lib/printer/label-templates';
import {copyToClipboard} from '@/lib/clipboard';
import type {Notify} from '@/lib/notify';
import {quickPrintLabel} from '@/lib/printer/quick-print';
import Link from "next/link";
import {product_slug} from '@/lib/location-slug';
import {linkClassName} from '@/lib/link-style';

export type Product = QueryProductsQuery['product'][number];

const columnHelper = createColumnHelper<DataTableFeatures, Product>();

// Brand and model, as on the product page; many models have no display name, only a name.
function getModelTitle(product: Product) {
    const model = product.model_id;
    return [model?.brand_id?.name, model?.display_name || model?.name].filter(Boolean).join(' ');
}

const notify: Notify = (notification) => toast.add(notification);

/** Names a row for screen readers: what it is, with its ID, as the model or name can repeat. */
function getRowLabel(product: Product): string {
    const model = getModelTitle(product);
    return model ? `${model} (${product.id})` : `Product ${product.id}`;
}


function ProductRowActions({product}: { product: Product }) {
    const printer = usePrinter();
    const [previewOpen, setPreviewOpen] = useState(false);
    const [changeLocationOpen, setChangeLocationOpen] = useState(false);

    const handleQuickPrint = () => quickPrintLabel(printer, product, productLabelTemplate, 2, notify);
    const handleCopyUri = () => copyToClipboard(product_slug + encodeURIComponent(product.id), notify);

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger
                    render={
                        <Button variant="ghost" className="h-8 w-8 p-0 pointer-coarse:h-10 pointer-coarse:w-10">
                            <span className="sr-only">Actions for {getRowLabel(product)}</span>
                            <HugeiconsIcon icon={MoreHorizontalIcon} className="h-4 w-4"/>
                        </Button>
                    }
                />
                <DropdownMenuContent>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Copy</DropdownMenuLabel>
                        <DropdownMenuItem
                            onClick={handleCopyUri}
                        >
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
                item={product}
                template={productLabelTemplate}
                open={previewOpen}
                onOpenChange={setPreviewOpen}
            />
            <ChangeProductLocationDialog
                productId={product.id}
                currentLocation={product.location}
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
        cell: ({row}) => {
            return (
                <div className="flex items-center">
                    <Link
                        href={`/product/${encodeURIComponent(row.original.id)}`}
                        className={`font-medium ${linkClassName}`}
                    >
                        <span className="font-mono text-xs text-muted-foreground hidden 2xl:inline">
                            {product_slug}
                        </span>
                        <span className="font-mono">
                            {row.original.id}
                        </span>
                    </Link>
                </div>
            );
        },
        meta: {label: 'ID', card: 'subtitle'},
    }),
    columnHelper.accessor(getModelTitle, {
        id: 'model',
        header: ({column}) => <DataTableColumnHeader column={column} title="Model"/>,
        cell: ({getValue}) => (
            <span className="block max-w-40 truncate sm:max-w-60" title={getValue() || undefined}>
                {getValue()}
            </span>
        ),
        // Sorts by brand, then model name; see lib/sort-fields.
        meta: {label: 'Model', card: 'title'},
    }),
    columnHelper.accessor('imei', {
        header: ({column}) => <DataTableColumnHeader column={column} title="IMEI"/>,
        cell: ({row}) => (
            <span className="block max-w-48 truncate font-mono" title={row.original.imei || undefined}>
                {row.original.imei}
            </span>
        ),
        meta: {hidePriority: 2, label: 'IMEI', card: 'field'},
    }),
    columnHelper.accessor('description', {
        header: ({column}) => <DataTableColumnHeader column={column} title="Description"/>,
        cell: ({row}) => (
            <span className="block max-w-75 truncate font-medium xl:max-w-125"
                  title={row.original.description || undefined}>
                {row.original.description}
            </span>
        ),
        meta: {hidePriority: 1, label: 'Description', card: 'detail'},
    }),
    columnHelper.accessor((row) => row.location?.name, {
        id: 'location',
        header: ({column}) => <DataTableColumnHeader column={column} title="Location"/>,
        cell: ({row}) => {
            const parent = row.original.location;
            if (!parent) return <span>—</span>;
            return (
                <Link
                    href={`/location/${encodeURIComponent(parent.id)}`}
                    className={`block max-w-32 truncate sm:max-w-48 ${linkClassName}`}
                    title={parent.name || undefined}
                >
                    {parent.name || 'Unnamed parent'}
                </Link>
            );
        },
        meta: {hidePriority: 3, label: 'Location', card: 'field'},
    }),
    columnHelper.accessor('status', {
        header: ({column}) => <DataTableColumnHeader column={column} title="Status"/>,
        cell: ({row}) => <StatusBadge status={row.original.status}/>,
        meta: {label: 'Status', card: 'badge'},
    }),
    {
        id: 'actions',
        cell: ({row}) => <ProductRowActions product={row.original}/>,
        meta: {card: 'actions'},
    },
]);
