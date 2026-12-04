import type {LabelPrinterUsb} from 'webzlp';
import {LabelPrinter} from 'webzlp';
import type {PrinterConnection, PrinterDevice, PrinterTransport} from '@/lib/printer/types';

const hex = (value: number) => `0x${value.toString(16).padStart(4, '0')}`;

export function isWebUsbSupported(): boolean {
    return typeof window !== 'undefined' && typeof navigator !== 'undefined' && 'usb' in navigator;
}

// USBDevice has no id of its own; vendor, product and serial identify a printer across reconnects
export function getUsbDeviceId(device: USBDevice): string {
    return [hex(device.vendorId), hex(device.productId), device.serialNumber ?? ''].join(':');
}

export function toPrinterDevice(device: USBDevice): PrinterDevice {
    return {
        connection: 'webusb',
        id: getUsbDeviceId(device),
        name: device.productName || 'Generic Zebra Label Printer',
        details: [
            {label: 'Manufacturer', value: device.manufacturerName || 'Zebra Technologies'},
            {label: 'Serial Number', value: device.serialNumber || 'N/A'},
            {label: 'USB Vendor ID', value: hex(device.vendorId)},
            {label: 'USB Product ID', value: hex(device.productId)},
        ],
    };
}

async function getPairedDevices(): Promise<USBDevice[]> {
    if (!isWebUsbSupported()) return [];
    try {
        return await navigator.usb.getDevices();
    } catch {
        return [];
    }
}

class WebUsbConnection implements PrinterConnection {
    public readonly device: PrinterDevice;
    private readonly usbDevice: USBDevice;
    private readonly printer: LabelPrinterUsb;

    constructor(usbDevice: USBDevice, printer: LabelPrinterUsb) {
        this.usbDevice = usbDevice;
        this.printer = printer;
        this.device = toPrinterDevice(usbDevice);
    }

    // WebZLP waits for the printer's status after every label, so a separate check isn't needed
    async ensureReady(): Promise<void> {
    }

    async send(document: Parameters<LabelPrinterUsb['sendDocument']>[0]): Promise<void> {
        const ok = await this.printer.sendDocument(document);
        if (!ok) throw new Error('Print job failed.');
    }

    watch(onLost: () => void): () => void {
        const handleDisconnect = (event: USBConnectionEvent) => {
            if (event.device === this.usbDevice) onLost();
        };
        navigator.usb.addEventListener('disconnect', handleDisconnect);
        return () => navigator.usb.removeEventListener('disconnect', handleDisconnect);
    }

    async dispose(): Promise<void> {
        try {
            await this.printer.dispose();
        } catch (err) {
            console.warn('Error during printer disposal:', err);
        }
    }
}

export const webUsbTransport: PrinterTransport = {
    type: 'webusb',

    async isAvailable() {
        return isWebUsbSupported();
    },

    async listDevices() {
        return (await getPairedDevices()).map(toPrinterDevice);
    },

    async requestDevice() {
        if (!isWebUsbSupported()) {
            throw new Error('WebUSB is not supported in this browser environment.');
        }
        try {
            return toPrinterDevice(await navigator.usb.requestDevice({filters: []}));
        } catch (err) {
            // Closing the browser's device picker is not an error
            if (err instanceof DOMException && err.name === 'NotFoundError') return null;
            throw err;
        }
    },

    async connect(target) {
        const paired = await getPairedDevices();
        const usbDevice = paired.find((device) => getUsbDeviceId(device) === target.id);
        if (!usbDevice) throw new Error(`${target.name} is not plugged in or has not been paired with this browser.`);

        const printer = await LabelPrinter.fromUSBDevice(
            usbDevice as unknown as Parameters<typeof LabelPrinter.fromUSBDevice>[0],
            {} as Parameters<typeof LabelPrinter.fromUSBDevice>[1]
        );
        return new WebUsbConnection(usbDevice, printer);
    },
};
