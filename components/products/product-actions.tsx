'use client';

import React, {useState} from 'react';
import {Button} from '@/components/ui/button';
import {toast} from '@/components/ui/toast';
import {LabelPreviewDialog} from '@/components/printer/label-preview-dialog';
import {ChangeProductLocationDialog} from '@/components/products/change-product-location-dialog';
import {usePrinter} from '@/hooks/use-printer';
import {type ProductLabelItem, productLabelTemplate} from '@/lib/printer/label-templates';
import {product_slug} from '@/lib/location-slug';
import {copyToClipboard} from '@/lib/clipboard';
import {quickPrintLabel} from '@/lib/printer/quick-print';
import type {Notify} from '@/lib/notify';
import {HugeiconsIcon} from '@hugeicons/react';
import {ClipboardCopy, Location08Icon, PrinterIcon} from '@hugeicons/core-free-icons';

const notify: Notify = (notification) => toast.add(notification);

type ProductActionsProps = {
    product: ProductLabelItem & { location: { id: string; name: string | null } | null };
    onLocationChanged?: (location: { id: string; name: string | null }) => void;
};

export function ProductActions({product, onLocationChanged}: ProductActionsProps) {
    const printer = usePrinter();
    const [previewOpen, setPreviewOpen] = useState(false);
    const [changeLocationOpen, setChangeLocationOpen] = useState(false);

    const handleCopyUri = () => copyToClipboard(product_slug + encodeURIComponent(product.id), notify);
    const handleQuickPrint = () => quickPrintLabel(printer, product, productLabelTemplate, 2, notify);

    return (
        <>
            <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Product actions">
                <Button type="button" variant="outline" onClick={handleCopyUri}>
                    <HugeiconsIcon icon={ClipboardCopy} data-icon="inline-start"/> Copy URI
                </Button>
                <Button type="button" variant="outline" onClick={() => setChangeLocationOpen(true)}>
                    <HugeiconsIcon icon={Location08Icon} data-icon="inline-start"/> Change Location
                </Button>
                <Button type="button" variant="outline" onClick={handleQuickPrint} disabled={printer.isPrinting}>
                    <HugeiconsIcon icon={PrinterIcon} data-icon="inline-start"/> Quick Tag (print 2 labels)
                </Button>
                <Button type="button" variant="outline" onClick={() => setPreviewOpen(true)}>
                    <HugeiconsIcon icon={PrinterIcon} data-icon="inline-start"/> Preview &amp; Print...
                </Button>
            </div>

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
                onLocationChanged={onLocationChanged}
            />
        </>
    );
}
