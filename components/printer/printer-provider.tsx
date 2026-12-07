'use client';

import React, {createContext, useCallback, useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {printerService} from '@/lib/printer/printer-service';
import {isWebUsbSupported} from '@/lib/printer/transports/webusb';
import {processBatchPrint} from '@/lib/printer/batch-print';
import {buildFeedDocument, buildLabelDocument, selectSupportedLabelSize} from '@/lib/printer/label-templates';
import {getLabelSize, getSavedPrinter, setSavedPrinter} from '@/hooks/use-local-configuration';
import type {
    LabelTemplate,
    PrinterConnection,
    PrinterConnectionAvailability,
    PrinterConnectionType,
    PrinterContextValue,
    PrinterDevice,
    PrinterState,
    PrintOptions,
} from '@/lib/printer/types';

// Jobs that don't choose a size print on the label size configured for this browser
function withConfiguredLabelSize<T, Content>(
    template: LabelTemplate<T, Content>,
    options?: PrintOptions,
): PrintOptions {
    return {...options, labelSize: options?.labelSize ?? selectSupportedLabelSize(template, getLabelSize())};
}

function errorMessage(err: unknown, fallback: string): string {
    return err instanceof Error ? err.message : fallback;
}

export const PrinterContext = createContext<PrinterContextValue | null>(null);

// WebUSB support never changes after load, so there is nothing to subscribe to
const subscribeToWebUsbSupport = () => () => {
}
const getWebUsbSupportedSnapshot = () => isWebUsbSupported()

// The server cannot see navigator.usb, so hydration renders as unknown before switching to the browser's value
const getServerWebUsbSupportedSnapshot = () => null

type ConnectionState = Pick<PrinterState, 'isConnected' | 'isConnecting' | 'isPrinting' | 'device' | 'error'>;

export function PrinterProvider({children}: { children: React.ReactNode }) {
    const webUsbSupported = useSyncExternalStore(
        subscribeToWebUsbSupport,
        getWebUsbSupportedSnapshot,
        getServerWebUsbSupportedSnapshot,
    );
    const [browserPrintAvailability, setBrowserPrintAvailability] = useState<PrinterConnectionAvailability>('unknown');
    const [state, setState] = useState<ConnectionState>(() => ({
        isConnected: false,
        isConnecting: false,
        isPrinting: false,
        device: null,
        error: null,
    }));
    const availabilityCheck = useRef<Promise<boolean> | null>(null);
    const stopWatching = useRef<(() => void) | null>(null);

    const availability: PrinterState['availability'] = {
        webusb: webUsbSupported === null ? 'unknown' : webUsbSupported ? 'available' : 'unavailable',
        browserprint: browserPrintAvailability,
    };

    // Browser Print is only probed when needed, since contacting it can prompt for local network access
    const probeBrowserPrint = useCallback((force = false): Promise<boolean> => {
        if (availabilityCheck.current && !force) return availabilityCheck.current;
        setBrowserPrintAvailability('checking');
        const check = printerService.isAvailable('browserprint').then((available) => {
            setBrowserPrintAvailability(available ? 'available' : 'unavailable');
            return available;
        });
        availabilityCheck.current = check;
        return check;
    }, []);

    const checkAvailability = useCallback(async (options?: { force?: boolean }): Promise<void> => {
        await probeBrowserPrint(options?.force);
    }, [probeBrowserPrint]);

    const adopt = useCallback((connection: PrinterConnection) => {
        stopWatching.current?.();
        setSavedPrinter({
            connection: connection.device.connection,
            id: connection.device.id,
            name: connection.device.name
        });
        setState((prev) => ({...prev, isConnecting: false, isConnected: true, device: connection.device, error: null}));
        stopWatching.current = connection.watch(() => {
            if (printerService.getActiveConnection() !== connection) return;
            stopWatching.current = null;
            void printerService.disconnect();
            setState((prev) => ({
                ...prev,
                isConnected: false,
                device: null,
                error: `${connection.device.name} is no longer reachable.`,
            }));
        });
    }, []);

    // Reconnect to the printer this browser used last, or to a paired USB printer
    useEffect(() => {
        let cancelled = false;

        async function tryAutoConnect() {
            const saved = getSavedPrinter();
            let target: { connection: PrinterConnectionType; id: string; name: string } | null = saved;
            if (saved?.connection === 'browserprint' && !(await probeBrowserPrint())) return;
            if (saved?.connection === 'webusb' && !isWebUsbSupported()) return;
            if (!target && isWebUsbSupported()) {
                const [paired] = await printerService.listDevices('webusb');
                if (paired) target = {connection: 'webusb', id: paired.id, name: paired.name};
            }
            if (!target || cancelled) return;

            try {
                const connection = await printerService.connect(target.connection, target);
                if (cancelled) {
                    await printerService.disconnect();
                    return;
                }
                adopt(connection);
            } catch (err) {
                if (!cancelled) console.warn('Printer auto-reconnect failed:', err);
            }
        }

        void tryAutoConnect();

        return () => {
            cancelled = true;
            stopWatching.current?.();
            stopWatching.current = null;
        };
    }, [adopt, probeBrowserPrint]);

    const listDevices = useCallback(
        (connection: PrinterConnectionType): Promise<PrinterDevice[]> => printerService.listDevices(connection),
        [],
    );

    const connect = useCallback(async (
        connection: PrinterConnectionType,
        device?: Pick<PrinterDevice, 'id' | 'name'>,
    ): Promise<boolean> => {
        setState((prev) => ({...prev, isConnecting: true, error: null}));
        try {
            const target = device ?? await printerService.requestDevice(connection);
            if (!target) {
                setState((prev) => ({...prev, isConnecting: false}));
                return false;
            }
            adopt(await printerService.connect(connection, target));
            return true;
        } catch (err) {
            setState((prev) => ({
                ...prev,
                isConnecting: false,
                isConnected: false,
                device: null,
                error: errorMessage(err, 'Failed to connect to printer.'),
            }));
            return false;
        }
    }, [adopt]);

    const disconnect = useCallback(async (): Promise<void> => {
        stopWatching.current?.();
        stopWatching.current = null;
        await printerService.disconnect();
        // Choosing to disconnect also stops this browser reconnecting on the next visit
        setSavedPrinter(null);
        setState((prev) => ({...prev, isConnected: false, device: null, error: null}));
    }, []);

    const printLabel = useCallback(
        async <T, Content>(
            item: T,
            template: LabelTemplate<T, Content>,
            options?: PrintOptions,
        ): Promise<boolean> => {
            const connection = printerService.getActiveConnection();
            if (!connection) {
                setState((prev) => ({...prev, error: 'No printer connected.'}));
                return false;
            }
            setState((prev) => ({...prev, isPrinting: true, error: null}));
            try {
                const document = await buildLabelDocument(item, template, withConfiguredLabelSize(template, options));
                await connection.ensureReady();
                await connection.send(document);
                return true;
            } catch (err) {
                setState((prev) => ({...prev, error: errorMessage(err, 'Print job failed.')}));
                return false;
            } finally {
                setState((prev) => ({...prev, isPrinting: false}));
            }
        },
        []
    );

    const printBatchLabels = useCallback(
        async <T, Content>(
            items: readonly T[],
            template: LabelTemplate<T, Content>,
            options?: PrintOptions,
        ): Promise<{ success: number; failed: number }> => {
            const connection = printerService.getActiveConnection();
            if (!connection) {
                setState((prev) => ({...prev, error: 'No printer connected.'}));
                return {success: 0, failed: items.length};
            }

            setState((prev) => ({...prev, isPrinting: true, error: null}));
            const batchOptions = withConfiguredLabelSize(template, options);
            try {
                // Checked once up front: a status check through Browser Print takes about a second
                await connection.ensureReady();
                return await processBatchPrint(
                    items,
                    (item) => buildLabelDocument(item, template, batchOptions),
                    (document) => connection.send(document),
                    (err) => {
                        setState((prev) => ({...prev, error: errorMessage(err, 'Print job failed.')}));
                    },
                );
            } catch (err) {
                setState((prev) => ({...prev, error: errorMessage(err, 'Print job failed.')}));
                return {success: 0, failed: items.length};
            } finally {
                setState((prev) => ({...prev, isPrinting: false}));
            }
        },
        []
    );

    const feedLabel = useCallback(async (): Promise<boolean> => {
        const connection = printerService.getActiveConnection();
        if (!connection) return false;
        try {
            await connection.ensureReady();
            await connection.send(buildFeedDocument());
            return true;
        } catch (err) {
            setState((prev) => ({...prev, error: errorMessage(err, 'Failed to feed a label.')}));
            return false;
        }
    }, []);

    const value: PrinterContextValue = {
        ...state,
        availability,
        isSupported: Object.values(availability).some((status) => status !== 'unavailable'),
        checkAvailability,
        listDevices,
        connect,
        disconnect,
        printLabel,
        printBatchLabels,
        feedLabel,
    };

    return <PrinterContext.Provider value={value}>{children}</PrinterContext.Provider>;
}
