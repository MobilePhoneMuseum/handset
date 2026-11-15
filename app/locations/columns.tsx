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
import {ChangeLocationParentDialog} from '@/components/locations/change-location-parent-dialog';
import {Checkbox} from '@/components/ui/checkbox';

export type Location = LocationRow;

const columnHelper = createColumnHelper<DataTableFeatures, LocationRow>();

export function LocationRowActions({location}: { location: Location }) {
    const {isConnected, printLabel} = usePrinter();
    const [previewOpen, setPreviewOpen] = useState(false);
    const [parentDialogOpen, setParentDialogOpen] = useState(false);

    const handleQuickPrint = async () => {
        if (!isConnected) {
            toast.add({type: 'error', description: 'Printer is not connected. Please connect via printer settings.'});
            return;
        }
        try {
            const ok = await printLabel(location, locationLabelTemplate, {labelSize: 'small_47x20', copies: 1});
            if (ok) {
                toast.add({
                    type: 'success',
                    description: `Printed label for ${locationLabelTemplate.displayName(location)}`
                });
            } else {
                toast.add({type: 'error', description: 'Print job failed.'});
            }
        } catch {
            toast.add({type: 'error', description: 'An error occurred while printing.'});
        }
    };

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
                        <DropdownMenuItem
                            onClick={() => navigator.clipboard.writeText(location_slug + encodeURIComponent(location.id))}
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
                        <DropdownMenuItem onClick={handleQuickPrint}>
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
            cell: ({row}) => {
                return (
                    <div className="flex items-center">
                        <Link
                            href={`/location/${encodeURIComponent(row.original.id)}`}
                            onClick={onNavigate}
                            className="font-medium  underline-offset-4 hover:underline"
                        >
                            <span className="font-mono text-xs text-muted-foreground hidden lg:inline">
                                {location_slug}
                            </span>
                            <span className="font-mono">
                                {row.original.id}
                            </span>
                        </Link>
                    </div>
                );
            },
        }),
        columnHelper.accessor('name', {
            id: 'name',
            header: ({column}) => <DataTableColumnHeader column={column} title="Name"/>,
            cell: ({row}) => (
                <Link
                    href={`/location/${encodeURIComponent(row.original.id)}`}
                    onClick={onNavigate}
                    className="font-medium underline-offset-4 hover:underline"
                >
                    {row.original.name || 'Unnamed location'}
                </Link>
            ),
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
                        className="text-primary underline-offset-4 hover:underline"
                    >
                        {parent.name || 'Unnamed parent'}
                    </Link>
                );
            },
            enableSorting: false,
        }),
        columnHelper.accessor('type', {
            header: 'Type',
            cell: ({row}) => getLocationTypeLabel(row.original.type) || '—',
            enableSorting: false,
        }),
        columnHelper.accessor('status', {
            header: ({column}) => <DataTableColumnHeader column={column} title="Status"/>,
            cell: ({row}) => {
                const status = row.original.status;
                const label = getLocationStatusLabel(status);
                return <StatusBadge status={status} label={label}/>;
            },
        }),
        {
            id: 'actions',
            cell: ({row}) => <LocationRowActions location={row.original}/>,
        },
    ]);
}
