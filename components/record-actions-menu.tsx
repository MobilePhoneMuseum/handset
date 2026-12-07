'use client';

import React, {useState} from 'react';
import {Button} from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {toast} from '@/components/ui/toast';
import {LabelPreviewDialog} from '@/components/printer/label-preview-dialog';
import {usePrinter} from '@/hooks/use-printer';
import {copyToClipboard} from '@/lib/clipboard';
import type {Notify} from '@/lib/notify';
import type {LabelTemplate} from '@/lib/printer/types';
import {quickPrintLabel} from '@/lib/printer/quick-print';
import {HugeiconsIcon} from '@hugeicons/react';
import {ClipboardCopyIcon, Menu01Icon, PrinterIcon} from '@hugeicons/core-free-icons';

const notify: Notify = (notification) => toast.add(notification);

type RecordActionsMenuProps<T, Content> = {
    item: T;
    /** The short link printed on the item's label, copied by "Copy URI". */
    uri: string;
    template: LabelTemplate<T, Content>;
    /** Labels printed by Quick Tag. */
    quickTagCount: number;
    /** The one Quick Modify action, e.g. changing the location; its dialog stays with the caller. */
    modify: { label: string; icon: React.ComponentProps<typeof HugeiconsIcon>['icon']; onSelect: () => void };
    /** Further menu groups, after Print. */
    children?: React.ReactNode;
};

/** The Actions menu on product, asset and location pages: copy, quick modify and print, plus any extras. */
export function RecordActionsMenu<T, Content>({
                                                  item,
                                                  uri,
                                                  template,
                                                  quickTagCount,
                                                  modify,
                                                  children,
                                              }: RecordActionsMenuProps<T, Content>) {
    const [previewOpen, setPreviewOpen] = useState(false);
    const printer = usePrinter();

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger
                    render={<Button variant="outline"><HugeiconsIcon icon={Menu01Icon}/> Actions...</Button>}
                />
                <DropdownMenuContent>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Copy</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => copyToClipboard(uri, notify)}>
                            <HugeiconsIcon icon={ClipboardCopyIcon}/> Copy URI
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Quick Modify</DropdownMenuLabel>
                        <DropdownMenuItem onClick={modify.onSelect}>
                            <HugeiconsIcon icon={modify.icon} data-icon="inline-start"/> {modify.label}
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuGroup>
                        <DropdownMenuLabel>Print</DropdownMenuLabel>
                        <DropdownMenuItem
                            onClick={() => quickPrintLabel(printer, item, template, quickTagCount, notify)}
                            disabled={printer.isPrinting}>
                            <HugeiconsIcon
                                icon={PrinterIcon}/> {`Quick Tag (print ${quickTagCount} label${quickTagCount === 1 ? '' : 's'})`}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setPreviewOpen(true)}>
                            <HugeiconsIcon icon={PrinterIcon}/> Preview &amp; Print...
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                    {children}
                </DropdownMenuContent>
            </DropdownMenu>
            <LabelPreviewDialog item={item} template={template} open={previewOpen} onOpenChange={setPreviewOpen}/>
        </>
    );
}
