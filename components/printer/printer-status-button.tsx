'use client';

import React, {useEffect, useState} from 'react';
import {usePrinter} from '@/hooks/use-printer';
import {PrinterSettingsDialog} from './printer-settings-dialog';
import {OPEN_PRINTER_SETTINGS_EVENT} from '@/lib/printer/quick-print';
import {HugeiconsIcon} from '@hugeicons/react';
import {PrinterIcon} from '@hugeicons/core-free-icons';
import {SidebarMenuButton, SidebarMenuItem} from "@/components/ui/sidebar";
import {cn} from '@/lib/utils';

export function getPrinterStatus({isSupported, isConnected, isPrinting}: {
    isSupported: boolean;
    isConnected: boolean;
    isPrinting: boolean;
}): { label: string; dotClassName: string } {
    if (!isSupported) return {label: 'Not supported', dotClassName: 'bg-amber-500'};
    if (!isConnected) return {label: 'Not connected', dotClassName: 'bg-muted-foreground/40'};
    if (isPrinting) return {label: 'Printing', dotClassName: 'bg-blue-500 animate-pulse motion-reduce:animate-none'};
    return {label: 'Connected', dotClassName: 'bg-emerald-500'};
}

export function PrinterStatusButton() {
    const printer = usePrinter();
    const [open, setOpen] = useState(false);
    const status = getPrinterStatus(printer);

    // Errors such as "Printer is not connected" offer a button that opens these settings.
    useEffect(() => {
        const openSettings = () => setOpen(true);
        window.addEventListener(OPEN_PRINTER_SETTINGS_EVENT, openSettings);
        return () => window.removeEventListener(OPEN_PRINTER_SETTINGS_EVENT, openSettings);
    }, []);

    return (
        <>
            <SidebarMenuItem key="printer">
                <SidebarMenuButton onClick={() => setOpen(true)} tooltip={`Label Printing: ${status.label}`}
                                   className="relative">
                    <HugeiconsIcon icon={PrinterIcon} className="size-4"/>
                    <span className="inline">Label Printing</span>
                    {/* The dot shows the status at a glance; the text is for screen readers. */}
                    <span className="sr-only">: {status.label}</span>
                    <span
                        aria-hidden="true"
                        // In the icon-only sidebar the dot sits on the printer icon's corner.
                        className={cn(
                            'size-2 shrink-0 rounded-full group-data-[collapsible=icon]:absolute group-data-[collapsible=icon]:top-1 group-data-[collapsible=icon]:right-1',
                            status.dotClassName,
                        )}
                    />
                </SidebarMenuButton>
            </SidebarMenuItem>

            <PrinterSettingsDialog open={open} onOpenChange={setOpen}/>
        </>
    );
}
