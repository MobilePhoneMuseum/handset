'use client';

import Link from 'next/link';
import {createColumnHelper} from '@tanstack/react-table';
import {DataTableFeatures} from '@/components/data-table-features';
import {DataTableColumnHeader} from '@/components/data-table-column-header';
import {StatusBadge} from '@/components/status-badge';
import {getLocationStatusLabel} from './location-status';
import {getLocationTypeLabel} from '@/lib/location-type';
import type {LocationRow} from './location-queries';
import React, {useState} from "react";
import {usePrinter} from "@/hooks/use-printer";
import {toast} from "@/components/ui/toast";
import {locationLabelTemplate} from "@/lib/printer/label-templates";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import {Button} from "@/components/ui/button";
import {HugeiconsIcon} from "@hugeicons/react";
import {ClipboardCopy, Location02Icon, MoreHorizontalIcon, PrinterIcon,} from "@hugeicons/core-free-icons";
import {LabelPreviewDialog} from "@/components/printer/label-preview-dialog";
import {location_slug} from '@/lib/location-slug';
import {copyToClipboard} from '@/lib/clipboard';
import type {Notify} from '@/lib/notify';
import {quickPrintLabel} from '@/lib/printer/quick-print';
import {ChangeLocationParentDialog} from '@/components/locations/change-location-parent-dialog';
import {Checkbox} from '@/components/ui/checkbox';
import {linkClassName} from '@/lib/link-style';
import {getLocationTitle} from '@/components/locations/location-summary-card';

export type Location = LocationRow;

const columnHelper = createColumnHelper<DataTableFeatures, LocationRow>();

const notify: Notify = (notification) => toast.add(notification);


export function LocationRowActions({location}: { location: Location }) {
    const printer = usePrinter();
    const [previewOpen, setPreviewOpen] = useState(false);
    const [parentDialogOpen, setParentDialogOpen] = useState(false);

    const handleQuickPrint = () => quickPrintLabel(printer, location, locationLabelTemplate, 1, notify);
    const handleCopyUri = () => copyToClipboard(location_slug + encodeURIComponent(location.id), notify);

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger
                    render={
                        <Button variant="ghost" className="h-8 w-8 p-0 pointer-coarse:h-10 pointer-coarse:w-10">
                            <span className="sr-only">Actions for {getLocationTitle(location)}</span>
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
                        <DropdownMenuItem onClick={() => setParentDialogOpen(true)}>
                            <HugeiconsIcon icon={Location02Icon}/> Parent Location
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Print</DropdownMenuLabel>
                        <DropdownMenuItem onClick={handleQuickPrint} disabled={printer.isPrinting}>
                            <HugeiconsIcon icon={PrinterIcon}/> Quick Tag (print 1 label)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setPreviewOpen(true)}>
                            <HugeiconsIcon icon={PrinterIcon}/> Preview & Print...
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                </DropdownMenuContent>
            </DropdownMenu>

            <LabelPreviewDialog
                item={location}
                template={locationLabelTemplate}
                open={previewOpen}
                onOpenChange={setPreviewOpen}
            />
            <ChangeLocationParentDialog
                locationId={location.id}
                locationName={location.name?.trim() || `Unnamed location (${location.id})`}
                canRemoveParent={Boolean(location.location)}
                open={parentDialogOpen}
                onOpenChange={setParentDialogOpen}
            />
        </>
    );
}

export function createLocationColumns(onNavigate: () => void) {
    return columnHelper.columns([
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
                    aria-label={`Select ${getLocationTitle(row.original)}`}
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
                            href={`/location/${encodeURIComponent(row.original.id)}`}
                            onClick={onNavigate}
                            className={`font-medium ${linkClassName}`}
                        >
                            <span className="font-mono text-xs text-muted-foreground hidden 2xl:inline">
                                {location_slug}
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
        columnHelper.accessor('name', {
            id: 'name',
            header: ({column}) => <DataTableColumnHeader column={column} title="Name"/>,
            cell: ({row}) => (
                <Link
                    href={`/location/${encodeURIComponent(row.original.id)}`}
                    onClick={onNavigate}
                    className={`block max-w-40 truncate font-medium sm:max-w-60 lg:max-w-75 ${linkClassName}`}
                    title={row.original.name || undefined}
                >
                    {row.original.name || 'Unnamed location'}
                </Link>
            ),
            meta: {label: 'Name', card: 'title'},
        }),
        columnHelper.accessor((row) => row.location?.name, {
            id: 'parent',
            header: 'Parent',
            cell: ({row}) => {
                const parent = row.original.location;
                if (!parent) return <span>—</span>;
                return (
                    <Link
                        href={`/location/${encodeURIComponent(parent.id)}`}
                        onClick={onNavigate}
                        className={`block max-w-32 truncate sm:max-w-48 ${linkClassName}`}
                        title={parent.name || undefined}
                    >
                        {parent.name || 'Unnamed parent'}
                    </Link>
                );
            },
            enableSorting: false,
            meta: {hidePriority: 2, label: 'Parent', card: 'field'},
        }),
        columnHelper.accessor('type', {
            header: 'Type',
            cell: ({row}) => getLocationTypeLabel(row.original.type) || '—',
            enableSorting: false,
            meta: {hidePriority: 1, label: 'Type', card: 'field'},
        }),
        columnHelper.accessor('status', {
            header: ({column}) => <DataTableColumnHeader column={column} title="Status"/>,
            cell: ({row}) => {
                const status = row.original.status;
                const label = getLocationStatusLabel(status);
                return <StatusBadge status={status} label={label}/>;
            },
            meta: {label: 'Status', card: 'badge'},
        }),
        {
            id: 'actions',
            cell: ({row}) => <LocationRowActions location={row.original}/>,
            meta: {card: 'actions'},
        },
    ]);
}
