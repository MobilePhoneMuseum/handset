import type {LabelPrinterUsb} from 'webzlp';

// Right now we only support printing the small phone labels - this will expand in future for things like container labels
export type LabelSize = 'small_47x20'

// export type LabelSize = 'small_47x20' | 'small_50x25' | 'medium_57x32' | 'large_100x150';

export interface LabelDimensions {
    widthDots: number;
    heightDots: number;
    dotsPerMm: number; // 8 dpmm = ~203 dpi
}

export interface PrintOptions {
    copies?: number;
    labelSize?: LabelSize;
    darkness?: number; // 0 to 30
}

export interface LabelRenderContext {
    labelSize: LabelSize;
    dimensions: LabelDimensions;
    renderDataMatrix: (message: string, x: number, y: number, size: number) => string;
    renderMuseumLogo: (x: number, y: number, height: number, width?: number) => string;
}

export interface LabelTemplate<T, Content> {
    supportedSizes: readonly LabelSize[];
    displayName: (item: T) => string;
    getContent: (item: T) => Content;
    render: (content: Content, context: LabelRenderContext) => string;
}

export interface PrinterState {
    isSupported: boolean;
    isConnected: boolean;
    isConnecting: boolean;
    isPrinting: boolean;
    printer: LabelPrinterUsb | null;
    device: USBDevice | null;
    error: string | null;
}

export interface PrinterContextValue extends PrinterState {
    connect: () => Promise<boolean>;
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
