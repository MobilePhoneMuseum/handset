'use client';

import React, {useEffect, useId, useState} from 'react';
import {usePrinter} from '@/hooks/use-printer';
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {toast} from '@/components/ui/toast';
import {HugeiconsIcon, type IconSvgElement} from '@hugeicons/react';
import {
    Alert02Icon,
    CheckmarkCircle02Icon,
    ComputerIcon,
    Loading03Icon,
    PrinterIcon,
    RefreshIcon,
    UsbIcon,
} from '@hugeicons/core-free-icons';
import {Alert, AlertDescription, AlertTitle} from "@/components/ui/alert";
import {AlertDialogMedia} from "@/components/ui/alert-dialog";
import {Field, FieldContent, FieldDescription, FieldGroup, FieldSeparator, FieldTitle} from "@/components/ui/field";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import {LabelSizeField} from "@/components/printer/label-size-field";
import type {PrinterConnectionType, PrinterDevice} from '@/lib/printer/types';

export const CONNECTION_NAMES: Record<PrinterConnectionType, string> = {
    webusb: 'USB (this browser)',
    browserprint: 'Zebra Browser Print',
};

interface PrinterSettingsDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function PrinterSettingsDialog({
                                          open,
                                          onOpenChange,
                                      }: PrinterSettingsDialogProps) {
    const {
        isSupported,
        isConnected,
        isPrinting,
        device,
        error,
        checkAvailability,
        disconnect,
        feedLabel,
    } = usePrinter();

    const [isFeeding, setIsFeeding] = useState(false);

    // Browser Print is only looked for once someone opens the printer settings
    useEffect(() => {
        if (open) void checkAvailability();
    }, [open, checkAvailability]);

    const handleDisconnect = async () => {
        await disconnect();
        toast.add({type: 'info', description: 'Printer disconnected'});
    };

    const handleFeed = async () => {
        setIsFeeding(true);
        try {
            const ok = await feedLabel();
            if (ok) {
                toast.add({type: 'info', description: 'Test feed completed'});
            } else {
                toast.add({type: 'error', description: 'Failed to send feed command'});
            }
        } catch {
            toast.add({type: 'error', description: 'Error feeding label'});
        } finally {
            setIsFeeding(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <HugeiconsIcon icon={PrinterIcon} className="size-5"/>
                        Printer Configuration
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    {/* Capability & Connection Status */}
                    <Alert>
                        {!isSupported ? (
                            <HugeiconsIcon icon={Alert02Icon} className="size-4"/>
                        ) : isConnected ? (
                            <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4"/>
                        ) : (
                            <HugeiconsIcon icon={PrinterIcon} className="size-4"/>
                        )}
                        <AlertTitle>{isConnected && device
                            ? `Connected via ${CONNECTION_NAMES[device.connection]}`
                            : !isSupported
                                ? 'No way to reach a printer from this browser'
                                : 'No printer connected'}</AlertTitle>
                        {error && <AlertDescription>{error}</AlertDescription>}
                    </Alert>

                    {/* Connected Device Info */}
                    {isConnected && device && (
                        <div className="space-y-2 rounded-none border p-3 text-xs">
                            <div className="font-semibold text-foreground uppercase tracking-wider text-[11px]">
                                Hardware Details
                            </div>
                            <div className="grid grid-cols-2 gap-y-1.5 text-muted-foreground">
                                <span className="font-medium text-foreground">Device Name:</span>
                                <span className="truncate">{device.name}</span>
                                {device.details.map(({label, value}) => (
                                    <React.Fragment key={label}>
                                        <span className="font-medium text-foreground">{label}:</span>
                                        <span className="truncate">{value}</span>
                                    </React.Fragment>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* FieldSeparator's negative margins assume a FieldGroup's gap, not the space-y above */}
                    {isConnected ? (
                        <FieldGroup className="gap-3">
                            <FieldSeparator/>
                            <LabelSizeField/>
                        </FieldGroup>
                    ) : (
                        <FieldGroup className="gap-3">
                            <WebUsbConnectField/>
                            <FieldSeparator/>
                            <BrowserPrintConnectField open={open}/>
                        </FieldGroup>
                    )}
                </div>

                {isConnected && (
                    <DialogFooter
                        className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between sm:space-x-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleDisconnect}
                            disabled={isPrinting || isFeeding}
                        >
                            Disconnect
                        </Button>
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={handleFeed}
                            disabled={isPrinting || isFeeding}
                            className="gap-1.5"
                        >
                            {isFeeding ? (
                                <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin"/>
                            ) : (
                                <HugeiconsIcon icon={PrinterIcon} className="size-4"/>
                            )}
                            Feed Test Label
                        </Button>
                    </DialogFooter>
                )}
            </DialogContent>
        </Dialog>
    );
}

async function connectWithToast(connected: Promise<boolean>) {
    try {
        if (await connected) {
            toast.add({type: 'success', description: 'Printer connected successfully'});
        }
    } catch {
        toast.add({type: 'error', description: 'An error occurred while connecting.'});
    }
}

/** Lays out a way of connecting beside its icon. */
function ConnectionSection({icon, children}: { icon: IconSvgElement; children: React.ReactNode }) {
    return (
        <div className="flex items-center gap-3">
            <AlertDialogMedia aria-hidden="true" className="mb-0 shrink-0">
                <HugeiconsIcon icon={icon}/>
            </AlertDialogMedia>
            <div className="min-w-0 flex-1">{children}</div>
        </div>
    );
}

/** Pairs a printer plugged into this computer through the browser's WebUSB device picker. */
function WebUsbConnectField() {
    const {availability, isConnecting, connect} = usePrinter();
    const isAvailable = availability.webusb === 'available';

    return (
        <ConnectionSection icon={UsbIcon}>
            <Field orientation="horizontal">
                <FieldContent>
                    <FieldTitle>{CONNECTION_NAMES.webusb}</FieldTitle>
                    <FieldDescription>
                        {isAvailable
                            ? 'Pair a printer plugged into this computer.'
                            : 'Needs a browser with WebUSB, such as Chrome or Edge, on HTTPS or localhost.'}
                    </FieldDescription>
                </FieldContent>
                <Button
                    size="sm"
                    className="gap-1.5"
                    onClick={() => connectWithToast(connect('webusb'))}
                    disabled={!isAvailable || isConnecting}
                >
                    <HugeiconsIcon icon={UsbIcon} className="size-4"/>
                    Pair
                </Button>
            </Field>
        </ConnectionSection>
    );
}

/** Lists the printers Zebra Browser Print can see and connects to the chosen one. */
function BrowserPrintConnectField({open}: { open: boolean }) {
    const {availability, isConnecting, checkAvailability, listDevices, connect} = usePrinter();
    const status = availability.browserprint;
    const selectId = useId();
    const [devices, setDevices] = useState<PrinterDevice[] | null>(null);
    const [chosenId, setChosenId] = useState<string | null>(null);

    useEffect(() => {
        if (!open || status !== 'available') return;
        let isCurrent = true;
        listDevices('browserprint')
            .catch((): PrinterDevice[] => [])
            .then((found) => {
                if (isCurrent) setDevices(found);
            });
        return () => {
            isCurrent = false;
        };
    }, [open, status, listDevices]);

    // Re-checking moves the status through 'checking', so the effect above reloads the printers
    const handleRefresh = () => checkAvailability({force: true});

    // Default to the first printer until one is chosen, and again if the chosen one disappears
    const selectedDevice = devices?.find(({id}) => id === chosenId) ?? devices?.[0];
    const items = (devices ?? []).map(({id, name}) => ({value: id, label: name}));
    const isChecking = status === 'unknown' || status === 'checking' || (status === 'available' && devices === null);

    if (status === 'unavailable') {
        return (
            <ConnectionSection icon={ComputerIcon}>
                <Field orientation="horizontal">
                    <FieldContent>
                        <FieldTitle>{CONNECTION_NAMES.browserprint}</FieldTitle>
                        <FieldDescription>Not Available</FieldDescription>
                    </FieldContent>
                    <Button
                        variant="outline"
                        size="icon-sm"
                        onClick={handleRefresh}
                        aria-label="Look for Browser Print again"
                    >
                        <HugeiconsIcon icon={RefreshIcon} className="size-4"/>
                    </Button>
                </Field>
            </ConnectionSection>
        );
    }

    return (
        <ConnectionSection icon={ComputerIcon}>
            <Field>
                <FieldContent>
                    <FieldTitle>{CONNECTION_NAMES.browserprint}</FieldTitle>
                    <FieldDescription>
                        {isChecking ? (
                            'Looking for Browser Print…'
                        ) : devices?.length === 0 ? (
                            "Browser Print is running but can't see any printers. Check the printer is on and connected."
                        ) : (
                            "Print through Zebra's desktop app - works in any browser, and with network and Bluetooth printers."
                        )}
                    </FieldDescription>
                </FieldContent>
                <div className="flex flex-col gap-2 sm:flex-row">
                    <Select
                        value={selectedDevice?.id ?? null}
                        items={items}
                        disabled={!items.length || isConnecting}
                        onValueChange={(value) => setChosenId(value as string | null)}
                    >
                        <SelectTrigger id={selectId} className="w-full min-w-0 sm:flex-1"
                                       aria-label="Browser Print printer">
                            <SelectValue placeholder={isChecking ? 'Searching…' : 'No printers found'}/>
                        </SelectTrigger>
                        <SelectContent>
                            {items.map(({value, label}) => (
                                <SelectItem key={value} value={value}>{label}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="icon-sm"
                            onClick={handleRefresh}
                            disabled={isChecking || isConnecting}
                            aria-label="Look for printers again"
                        >
                            <HugeiconsIcon icon={RefreshIcon} className={`size-4 ${isChecking ? 'animate-spin' : ''}`}/>
                        </Button>
                        <Button
                            size="sm"
                            className="h-9 flex-1 gap-1.5 sm:flex-none pointer-coarse:h-10"
                            onClick={() => selectedDevice && connectWithToast(connect('browserprint', selectedDevice))}
                            disabled={!selectedDevice || isConnecting}
                        >
                            {isConnecting ? (
                                <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin"/>
                            ) : (
                                <HugeiconsIcon icon={ComputerIcon} className="size-4"/>
                            )}
                            Connect
                        </Button>
                    </div>
                </div>
            </Field>
        </ConnectionSection>
    );
}
