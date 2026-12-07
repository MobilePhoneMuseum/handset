import type {PrinterConnection, PrinterConnectionType, PrinterDevice, PrinterTransport} from '@/lib/printer/types';
import {webUsbTransport} from '@/lib/printer/transports/webusb';
import {browserPrintTransport} from '@/lib/printer/transports/browser-print';

export class PrinterService {
    private connection: PrinterConnection | null = null;
    private readonly transports: Record<PrinterConnectionType, PrinterTransport>;

    constructor(transports: Record<PrinterConnectionType, PrinterTransport>) {
        this.transports = transports;
    }

    public isAvailable(type: PrinterConnectionType): Promise<boolean> {
        return this.transports[type].isAvailable();
    }

    public listDevices(type: PrinterConnectionType): Promise<PrinterDevice[]> {
        return this.transports[type].listDevices();
    }

    /** Asks the user to pick a printer if the transport needs a permission prompt, otherwise returns null. */
    public async requestDevice(type: PrinterConnectionType): Promise<PrinterDevice | null> {
        return (await this.transports[type].requestDevice?.()) ?? null;
    }

    public async connect(type: PrinterConnectionType, device: Pick<PrinterDevice, 'id' | 'name'>): Promise<PrinterConnection> {
        await this.disconnect();
        this.connection = await this.transports[type].connect(device);
        return this.connection;
    }

    public async disconnect(): Promise<void> {
        const connection = this.connection;
        this.connection = null;
        await connection?.dispose();
    }

    public getActiveConnection(): PrinterConnection | null {
        return this.connection;
    }
}

export const printerService = new PrinterService({
    webusb: webUsbTransport,
    browserprint: browserPrintTransport,
});
