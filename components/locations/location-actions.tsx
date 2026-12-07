'use client';

import React, {useState} from 'react';
import {useRouter} from 'next/navigation';
import {Button} from '@/components/ui/button';
import {toast} from '@/components/ui/toast';
import {LabelPreviewDialog} from '@/components/printer/label-preview-dialog';
import {ChangeLocationParentDialog} from '@/components/locations/change-location-parent-dialog';
import {getLocationTitle} from '@/components/locations/location-summary-card';
import type {LocationDetails} from '@/app/locations/location-queries';
import {usePrinter} from '@/hooks/use-printer';
import {locationLabelTemplate} from '@/lib/printer/label-templates';
import {location_slug} from '@/lib/location-slug';
import {copyToClipboard} from '@/lib/clipboard';
import {quickPrintLabel} from '@/lib/printer/quick-print';
import type {Notify} from '@/lib/notify';
import {HugeiconsIcon} from '@hugeicons/react';
import {ClipboardCopy, Location02Icon, PrinterIcon, TaskDone01Icon} from '@hugeicons/core-free-icons';

const notify: Notify = (notification) => toast.add(notification);

type LocationActionsProps = {
    location: LocationDetails;
    onParentChanged?: (parent: { id: string; name: string | null } | null) => void;
};

export function LocationActions({location, onParentChanged}: LocationActionsProps) {
    const router = useRouter();
    const printer = usePrinter();
    const [previewOpen, setPreviewOpen] = useState(false);
    const [parentDialogOpen, setParentDialogOpen] = useState(false);

    const handleCopyUri = () => copyToClipboard(location_slug + encodeURIComponent(location.id), notify);
    const handleQuickPrint = () => quickPrintLabel(printer, location, locationLabelTemplate, 1, notify);

    return (
        <>
            <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Location actions">
                <Button type="button" variant="outline" onClick={handleCopyUri}>
                    <HugeiconsIcon icon={ClipboardCopy} data-icon="inline-start"/> Copy URI
                </Button>
                <Button type="button" variant="outline" onClick={() => setParentDialogOpen(true)}>
                    <HugeiconsIcon icon={Location02Icon} data-icon="inline-start"/> Parent Location
                </Button>
                <Button type="button" variant="outline" onClick={handleQuickPrint} disabled={printer.isPrinting}>
                    <HugeiconsIcon icon={PrinterIcon} data-icon="inline-start"/> Quick Tag (print 1 label)
                </Button>
                <Button type="button" variant="outline" onClick={() => setPreviewOpen(true)}>
                    <HugeiconsIcon icon={PrinterIcon} data-icon="inline-start"/> Preview &amp; Print...
                </Button>
                <Button type="button" variant="outline"
                        onClick={() => router.push(`/location/${encodeURIComponent(location.id)}/audit`)}>
                    <HugeiconsIcon icon={TaskDone01Icon} data-icon="inline-start"/> Audit Location
                </Button>
            </div>

            <LabelPreviewDialog
                item={location}
                template={locationLabelTemplate}
                open={previewOpen}
                onOpenChange={setPreviewOpen}
            />
            <ChangeLocationParentDialog
                key={location.id}
                locationId={location.id}
                locationName={getLocationTitle(location)}
                canRemoveParent={Boolean(location.location)}
                open={parentDialogOpen}
                onOpenChange={setParentDialogOpen}
                onParentChanged={onParentChanged}
            />
        </>
    );
}
