import type {Device, Printer} from 'browserprint-es';
import type {IDocument} from 'webzlp';
import {
    getCommandSetForLanguage,
    getNewTranspileState,
    PrinterCommandLanguage,
    PrinterConfig,
    transpileDocument
} from 'webzlp';
import type {PrinterConnection, PrinterDevice, PrinterTransport} from '@/lib/printer/types';

// Browser Print answers quickly when running; an unapproved site's request is held until the user answers its prompt
const AVAILABILITY_TIMEOUT_MS = 3000;
// Each read through Browser Print takes about a second, and up to 3.5s when the printer has nothing to say
const STATUS_TIMEOUT_MS = 10000;
const WATCH_INTERVAL_MS = 15000;
const FAILED_CHECKS_BEFORE_LOST = 2;

const CONNECTION_LABELS: Record<Device['connection'], string> = {
    usb: 'USB',
    network: 'Network',
    bluetooth: 'Bluetooth',
    driver: 'Printer driver',
};

// Loaded on first use so the library, which reads browser globals, never runs on the server
const loadBrowserPrint = () => import('browserprint-es');

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// browserprint-es rejects with Browser Print's response text rather than an Error
function describe(err: unknown): string {
    if (err instanceof Error) return err.message;
    return typeof err === 'string' && err.length > 0 ? err : 'Browser Print did not respond';
}

// The manufacturer is sent by Browser Print but not exposed in browserprint-es's typings
function getManufacturer(device: Device): string | undefined {
    return (device as unknown as { manufacturer?: string }).manufacturer;
}

export function toPrinterDevice(device: Device, info?: { model: string; firmware: string }): PrinterDevice {
    const details = [
        {label: 'Connection', value: CONNECTION_LABELS[device.connection] ?? device.connection},
        {label: 'Manufacturer', value: getManufacturer(device) || 'Zebra Technologies'},
    ];
    if (info?.model) details.push({label: 'Model', value: info.model});
    if (info?.firmware) details.push({label: 'Firmware', value: info.firmware});
    return {connection: 'browserprint', id: device.uid, name: device.name, details};
}

/**
 * Compiles a WebZLP document to ZPL for sending through Browser Print.
 *
 * WebZLP follows every print with a status query and waits for the reply, but replies come back through Browser
 * Print at about 1KB a second, so the query is left out and status is checked separately by `ensureReady`.
 */
export function compileToZpl(document: IDocument): string {
    const commandSet = getCommandSetForLanguage(PrinterCommandLanguage.zpl);
    if (!commandSet) throw new Error('ZPL is not supported by this version of WebZLP.');
    const commands = document.commands.filter((command) => command.type !== 'GetStatus');
    const compiled = transpileDocument({commands}, commandSet, getNewTranspileState(new PrinterConfig()));
    return compiled.transactions
        .map(({commands: data}) => (typeof data === 'string' ? data : new TextDecoder().decode(data)))
        .join('');
}

async function getStatus(printer: Printer) {
    return withTimeout(printer.getStatusAsync(), STATUS_TIMEOUT_MS, `${printer.device.name} did not report its status.`);
}

class BrowserPrintConnection implements PrinterConnection {
    public readonly device: PrinterDevice;
    private readonly printer: Printer;
    private readonly bpDevice: Device;
    private busy = false;
    private disposed = false;
    private stopWatching: (() => void) | null = null;

    constructor(bpDevice: Device, printer: Printer, device: PrinterDevice) {
        this.bpDevice = bpDevice;
        this.printer = printer;
        this.device = device;
    }

    async ensureReady(): Promise<void> {
        const status = await getStatus(this.printer);
        if (!status.isPrinterReady()) throw new Error(`${this.device.name} is not ready: ${status.getMessage()}.`);
    }

    async send(document: IDocument): Promise<void> {
        const zpl = compileToZpl(document);
        this.busy = true;
        try {
            await this.bpDevice.sendAsync(zpl);
        } catch (err) {
            throw new Error(`Could not send to ${this.device.name}: ${describe(err)}`);
        } finally {
            this.busy = false;
        }
    }

    // Browser Print has no disconnect event, so the printer's status is polled while the page is visible
    watch(onLost: () => void): () => void {
        let failures = 0;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let stopped = false;

        const check = async () => {
            if (stopped || this.disposed) return;
            if (!this.busy && document.visibilityState === 'visible') {
                try {
                    const status = await getStatus(this.printer);
                    failures = status.offline ? failures + 1 : 0;
                } catch {
                    failures++;
                }
                if (stopped || this.disposed) return;
                if (failures >= FAILED_CHECKS_BEFORE_LOST) {
                    stopped = true;
                    onLost();
                    return;
                }
            }
            timer = setTimeout(check, WATCH_INTERVAL_MS);
        };
        timer = setTimeout(check, WATCH_INTERVAL_MS);

        const stop = () => {
            stopped = true;
            clearTimeout(timer);
        };
        this.stopWatching = stop;
        return stop;
    }

    async dispose(): Promise<void> {
        this.disposed = true;
        this.stopWatching?.();
    }
}

async function getLocalPrinters(): Promise<Device[]> {
    const {default: BrowserPrint} = await loadBrowserPrint();
    const found = await withTimeout(
        BrowserPrint.getLocalDevicesAsync(),
        AVAILABILITY_TIMEOUT_MS,
        'Browser Print did not respond.',
    );
    const devices = Array.isArray(found) ? found : (found.printer ?? []);
    return devices.filter((device) => Boolean(device.uid));
}

export const browserPrintTransport: PrinterTransport = {
    type: 'browserprint',

    async isAvailable() {
        if (typeof window === 'undefined') return false;
        try {
            const {default: BrowserPrint} = await loadBrowserPrint();
            const configuration = await withTimeout(
                BrowserPrint.getApplicationConfigurationAsync(),
                AVAILABILITY_TIMEOUT_MS,
                'Browser Print did not respond.',
            );
            return configuration !== null;
        } catch {
            return false;
        }
    },

    async listDevices() {
        return (await getLocalPrinters()).map((device) => toPrinterDevice(device));
    },

    async connect(target) {
        const printers = await getLocalPrinters();
        // USB ids include the bus address, which changes when the printer is replugged; names include the serial
        const bpDevice = printers.find((device) => device.uid === target.id)
            ?? printers.find((device) => device.name === target.name);
        if (!bpDevice) throw new Error(`Browser Print can't see ${target.name}. Check it is switched on and connected.`);

        const {Printer} = await loadBrowserPrint();
        const printer = new Printer(bpDevice);
        const status = await getStatus(printer).catch((err: unknown) => {
            throw new Error(`Could not reach ${bpDevice.name}: ${describe(err)}`);
        });
        if (status.offline) throw new Error(`${bpDevice.name} is offline.`);

        // getInfo's promise form loses `this` in browserprint-es, so it's called with callbacks
        const info = await withTimeout(
            new Promise<{ model: string; firmware: string }>((resolve, reject) => {
                printer.getInfo((value) => resolve(value as { model: string; firmware: string }), reject);
            }),
            STATUS_TIMEOUT_MS,
            'No printer info',
        ).catch(() => undefined);
        return new BrowserPrintConnection(bpDevice, printer, toPrinterDevice(bpDevice, info));
    },
};
