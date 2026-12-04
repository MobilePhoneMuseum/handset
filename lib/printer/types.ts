import type {IDocument} from 'webzlp';

export const LABEL_SIZES = ['small_50x20', 'small_45x20', 'medium_70x30'] as const

export type LabelSize = (typeof LABEL_SIZES)[number]

export interface LabelDimensions {
    widthDots: number;
    heightDots: number;
    dotsPerMm: number; // 8 dpmm = ~203 dpi
}

// The canvas a label is drawn on; label sizes using a layout are scaled to fit it
export type LabelLayout = LabelDimensions;

export interface LabelSizeDefinition extends LabelDimensions {
    layout: LabelLayout;
}

export interface PrintOptions {
    copies?: number;
    labelSize?: LabelSize;
    darkness?: number; // 0 to 30
}

export interface LabelRenderContext {
    labelSize: LabelSize;
    layout: LabelLayout;
    renderDataMatrix: (message: string, x: number, y: number, size: number) => string;
    renderMuseumLogo: (x: number, y: number, height: number, width?: number) => string;
}

export interface LabelTemplate<T, Content> {
    supportedSizes: readonly LabelSize[];
    displayName: (item: T) => string;
    getContent: (item: T) => Content;
    render: (content: Content, context: LabelRenderContext) => string;
}

// WebUSB talks to the printer from this browser; Browser Print goes through Zebra's desktop app
export const PRINTER_CONNECTION_TYPES = ['webusb', 'browserprint'] as const;

export type PrinterConnectionType = (typeof PRINTER_CONNECTION_TYPES)[number];

// 'unknown' until checked: Browser Print is only probed on demand, so visitors who never print aren't prompted
export type PrinterConnectionAvailability = 'unknown' | 'checking' | 'available' | 'unavailable';

export interface PrinterDeviceDetail {
    label: string;
    value: string;
}

export interface PrinterDevice {
    connection: PrinterConnectionType;
    // Stable within a connection type, so it can be saved and used to reconnect
    id: string;
    name: string;
    details: PrinterDeviceDetail[];
}

/** An open connection to one printer. */
export interface PrinterConnection {
    readonly device: PrinterDevice;
    /** Throws with a reason the user can act on (paper out, head open…) when the printer can't print right now. */
    ensureReady: () => Promise<void>;
    send: (document: IDocument) => Promise<void>;
    /** Calls `onLost` once if the printer goes away; returns a function that stops watching. */
    watch: (onLost: () => void) => () => void;
    dispose: () => Promise<void>;
}

export interface PrinterTransport {
    readonly type: PrinterConnectionType;
    isAvailable: () => Promise<boolean>;
    /** Printers that can be connected without asking the user to pick one. */
    listDevices: () => Promise<PrinterDevice[]>;
    /** Asks the user to choose a printer, for transports that need a browser permission prompt. */
    requestDevice?: () => Promise<PrinterDevice | null>;
    /** Connects to the printer with this id; transports whose ids can change may fall back to matching the name. */
    connect: (device: Pick<PrinterDevice, 'id' | 'name'>) => Promise<PrinterConnection>;
}

export interface SavedPrinter {
    connection: PrinterConnectionType;
    id: string;
    name: string;
}

export interface PrinterState {
    // True unless every connection type is known to be unavailable
    isSupported: boolean;
    availability: Record<PrinterConnectionType, PrinterConnectionAvailability>;
    isConnected: boolean;
    isConnecting: boolean;
    isPrinting: boolean;
    device: PrinterDevice | null;
    error: string | null;
}

export interface PrinterContextValue extends PrinterState {
    /** Checks which connection types this browser can use, probing Browser Print if it hasn't been yet. */
    checkAvailability: (options?: { force?: boolean }) => Promise<void>;
    listDevices: (connection: PrinterConnectionType) => Promise<PrinterDevice[]>;
    /** Connects to `device`, or asks the user to pick one when the transport supports it. */
    connect: (connection: PrinterConnectionType, device?: Pick<PrinterDevice, 'id' | 'name'>) => Promise<boolean>;
    disconnect: () => Promise<void>;
    printLabel: <T, Content>(
        item: T,
        template: LabelTemplate<T, Content>,
        options?: PrintOptions
    ) => Promise<boolean>;
    printBatchLabels: <T, Content>(
        items: readonly T[],
        template: LabelTemplate<T, Content>,
        options?: PrintOptions,
    ) => Promise<{ success: number; failed: number }>;
    feedLabel: () => Promise<boolean>;
}
