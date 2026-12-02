import type {LabelPrinterUsb} from 'webzlp';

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
