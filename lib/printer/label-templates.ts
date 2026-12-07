import type {IDocument} from 'webzlp';
import {LabelDocumentBuilder, ReadyToPrintDocuments, SetLabelDimensionsCommand} from 'webzlp';
import {DATAMatrix, encodeToMatrix} from 'datamatrix-svg-ts';
import qrcode from 'qrcode-generator';
import icon from '@/public/icon.svg';
import type {
    LabelLayout,
    LabelRenderContext,
    LabelSize,
    LabelSizeDefinition,
    LabelTemplate,
    PrintOptions,
} from './types';
import {createLabelFontFaceStyles} from './label-fonts';
import env from "@/lib/env";

export const SMALL_LABEL_LAYOUT: LabelLayout = {
    widthDots: 406,
    heightDots: 160,
    dotsPerMm: 8,
};

export const MEDIUM_LABEL_LAYOUT: LabelLayout = {
    widthDots: 560,
    heightDots: 240,
    dotsPerMm: 8,
};

export const LABEL_DIMENSIONS: Record<LabelSize, LabelSizeDefinition> = {
    small_50x20: {
        widthDots: 406,
        heightDots: 160,
        dotsPerMm: 8,
        layout: SMALL_LABEL_LAYOUT,
    },
    small_45x20: {
        widthDots: 360,
        heightDots: 160,
        dotsPerMm: 8,
        layout: SMALL_LABEL_LAYOUT,
    },
    medium_70x30: {
        widthDots: 540,
        heightDots: 240,
        dotsPerMm: 8,
        layout: MEDIUM_LABEL_LAYOUT,
    },
    // small_50x25: {
    //     widthDots: 406,
    //     heightDots: 203,
    //     dotsPerMm: 8,
    // },
    // medium_57x32: {
    //     widthDots: 457,
    //     heightDots: 254,
    //     dotsPerMm: 8,
    // },
    // large_100x150: {
    //     widthDots: 812,
    //     heightDots: 1218,
    //     dotsPerMm: 8,
    // },
};

export const LABEL_SIZE_LABELS: Record<LabelSize, string> = {
    small_50x20: '50mm x 20mm (small)',
    small_45x20: '45mm x 20mm (small)',
    medium_70x30: '70mm x 30mm (medium)',
};

function escapeXml(value: string): string {
    return value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&apos;');
}

function truncateText(value: string, maxLength: number, truncatedLength: number): string {
    return value.length > maxLength ? `${value.substring(0, truncatedLength)}...` : value;
}

export function resolveLabelSize<T, Content>(
    template: LabelTemplate<T, Content>,
    requestedSize?: LabelSize,
): LabelSize {
    const labelSize = requestedSize ?? template.supportedSizes[0];
    if (!labelSize || !template.supportedSizes.includes(labelSize) || !LABEL_DIMENSIONS[labelSize]) {
        throw new Error(`The label template does not support label size "${labelSize ?? ''}".`);
    }
    return labelSize;
}

/** Picks the first preferred size the template supports, falling back to the template's default size. */
export function selectSupportedLabelSize<T, Content>(
    template: LabelTemplate<T, Content>,
    ...preferredSizes: (LabelSize | null | undefined)[]
): LabelSize | undefined {
    const preferred = preferredSizes.find((size) => size && template.supportedSizes.includes(size));
    return preferred ?? template.supportedSizes[0];
}

function createRenderContext(labelSize: LabelSize): LabelRenderContext {
    return {
        labelSize,
        layout: LABEL_DIMENSIONS[labelSize].layout,
        renderDataMatrix: renderDataMatrixSvg,
        renderMuseumLogo,
    };
}

/**
 * Renders a DataMatrix barcode SVG block using datamatrix-svg-ts.
 */
function renderDataMatrixSvg(
    message: string,
    x: number,
    y: number,
    size: number
): string {
    try {
        if (typeof document !== 'undefined') {
            const dataMatrixEl = DATAMatrix({
                message,
                allowEmptyMessage: true,
                padding: 1,
                palette: {foreground: '#000000', background: '#ffffff'},
            });
            dataMatrixEl.setAttribute('x', String(x));
            dataMatrixEl.setAttribute('y', String(y));
            dataMatrixEl.setAttribute('width', String(size));
            dataMatrixEl.setAttribute('height', String(size));
            return dataMatrixEl.outerHTML;
        }

        const {matrix, width, height} = encodeToMatrix(message, false, true);
        const padding = 1;
        const svgWidth = width + padding * 2;
        const svgHeight = height + padding * 2;
        let pathData = '';
        let currentY = height;
        while (currentY--) {
            let runLength = 0;
            let currentX = width;
            while (currentX--) {
                const row = matrix[currentY];
                if (row && row[currentX]) {
                    runLength++;
                    if (!row[currentX - 1]) {
                        pathData += `M${currentX},${currentY}h${runLength}v1h-${runLength}v-1z`;
                        runLength = 0;
                    }
                }
            }
        }
        return `
<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 ${svgWidth} ${svgHeight}" fill="#000000" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
  <path fill="#ffffff" d="M0,0v${svgHeight}h${svgWidth}V0H0Z"/>
  <path transform="matrix(1,0,0,1,${padding},${padding})" d="${pathData}"/>
</svg>
    `.trim();
    } catch (err) {
        throw new Error('Failed to generate DataMatrix SVG.', {cause: err});
    }
}

function renderQrCodeSvg(message: string, x: number, y: number, size: number): string {
    try {
        const qrCode = qrcode(0, 'M');
        qrCode.addData(message);
        qrCode.make();
        const svg = qrCode.createSvgTag({cellSize: 1, margin: 0, scalable: true});
        return svg.replace('<svg ', `<svg x="${x}" y="${y}" width="${size}" height="${size}" `);
    } catch (err) {
        throw new Error('Failed to generate QR code SVG.', {cause: err});
    }
}

/**
 * Renders the Mobile Phone Museum icon SVG block.
 */
function renderMuseumLogo(
    x: number,
    y: number,
    height: number,
    width?: number
): string {
    const iconWidth = width ?? Math.round(height * (icon.width / icon.height));
    return `
<svg x="${x}" y="${y}" width="${iconWidth}" height="${height}" viewBox="0 0 31 49" fill="black" xmlns="http://www.w3.org/2000/svg">
  <g transform="matrix(1,0,0,1,-77.782,-89.764)">
    <path d="M81.617,134.272L98.969,134.272L104.312,128.929L104.312,93.6L86.96,93.6L81.617,98.943L81.617,134.272ZM100.557,138.107L77.782,138.107L77.782,97.417L78.343,96.792L85.371,89.764L108.147,89.764L108.147,130.517L100.557,138.107Z" fill="black" fill-rule="nonzero"/>
  </g>
</svg>
  `.trim();
}

function renderProductLabelContent(content: ProductLabelContent, context: LabelRenderContext): string {
    return context.layout === MEDIUM_LABEL_LAYOUT
        ? renderMediumProductLabel(content, context)
        : renderSmallProductLabel(content, context);
}

function renderSmallProductLabel(content: ProductLabelContent, context: LabelRenderContext): string {
    const {widthDots, heightDots} = context.layout;
    const productModelName = escapeXml(truncateText(content.modelName, 24, 21));
    const productModelManu = escapeXml(truncateText(content.manufacturer, 30, 28));
    const productId = escapeXml(content.encodedId);
    const imei = content.imei ? escapeXml(content.imei) : '';

    const qrMargin = 8;
    const qrSize = Math.max(heightDots - qrMargin * 2, 60);
    const qrX = qrMargin;
    const qrY = qrMargin;

    const qrSvgBlock = context.renderDataMatrix(content.targetUrl, qrX, qrY, qrSize);

    const textX = qrX + qrSize + 0;
    const textRight = widthDots - 8;
    const logoHeight = 16;
    const logoWidth = Math.round(logoHeight * (icon.width / icon.height));
    const logoSvg = context.renderMuseumLogo(textX, 8, logoHeight, logoWidth);
    const brandingTextX = textX + logoWidth + 6;

    return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${widthDots} ${heightDots}" width="${widthDots}" height="${heightDots}">
  <rect width="${widthDots}" height="${heightDots}" fill="white" />
  <rect x="4" y="4" width="${widthDots - 8}" height="${heightDots - 8}" fill="none" />

  <!-- Barcode on left side -->
  ${qrSvgBlock}

  <!-- Compact Header / Branding with Museum Logo -->
  ${logoSvg}
  <text x="${brandingTextX}" y="21" font-family="Galano Grotesque, sans-serif" font-size="18" font-weight="700" fill="black" letter-spacing="0.5">
    Mobile Phone Museum
  </text>
  <line x1="${textX}" y1="28" x2="${textRight}" y2="28" stroke="black" stroke-width="1" />

  <!-- Device Manufacturer -->
  <text x="${textX}" y="48" font-family="Galano Grotesque, sans-serif" font-size="15" font-weight="400" fill="black">
    ${productModelManu}
  </text>

  <!-- Device Title -->
  <text x="${textX}" y="75" font-family="Galano Grotesque, sans-serif" font-size="18" font-weight="700" fill="black">
    ${productModelName}
  </text>
  

  <!-- Product ID and IMEI -->
  ${
        imei != ""
            ? `<text x="${textX}" y="98" font-family="monospace, sans-serif" font-size="12" fill="black">S/N: ${imei}</text>`
            : ''
    }
  
  <line x1="${textX}" y1="110" x2="${textRight}" y2="110" stroke="black" stroke-width="1" />

  <!-- Short URL -->
  <text x="${textX}" y="140" font-family="monospace, sans-serif" font-size="22" fill="black">
    ${new URL(env.appShortUrl).host}/${content.shortPath}/${productId}
  </text>
</svg>
    `.trim();
}

function renderMediumProductLabel(content: ProductLabelContent, context: LabelRenderContext): string {
    const {widthDots, heightDots} = context.layout;
    const productModelName = escapeXml(truncateText(content.modelName, 29, 26));
    const productModelManu = escapeXml(truncateText(content.manufacturer, 30, 28));
    const productId = escapeXml(content.encodedId);
    const imei = content.imei ? escapeXml(content.imei) : '';

    const margin = 12;
    const headerLineY = 44;
    const qrY = headerLineY + 8;
    const qrSize = heightDots - qrY - margin;
    const qrSvgBlock = context.renderDataMatrix(content.targetUrl, margin, qrY, qrSize);

    const textX = margin + qrSize + 16;
    const textRight = widthDots - margin;
    const logoHeight = 24;
    const logoWidth = Math.round(logoHeight * (icon.width / icon.height));
    const logoSvg = context.renderMuseumLogo(margin, 10, logoHeight, logoWidth);
    const brandingTextX = margin + logoWidth + 8;

    return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${widthDots} ${heightDots}" width="${widthDots}" height="${heightDots}">
  <rect width="${widthDots}" height="${heightDots}" fill="white" />

  <!-- Header / Branding with Museum Logo -->
  ${logoSvg}
  <text x="${brandingTextX}" y="29" font-family="Galano Grotesque, sans-serif" font-size="18" font-weight="700" fill="black" letter-spacing="1">
    Mobile Phone Museum
  </text>
  <line x1="${margin}" y1="${headerLineY}" x2="${textRight}" y2="${headerLineY}" stroke="black" stroke-width="1" />

  <!-- Barcode on left side below header -->
  ${qrSvgBlock}

  <!-- Device Manufacturer -->
  <text x="${textX}" y="80" font-family="Galano Grotesque, sans-serif" font-size="20" font-weight="400" fill="black">
    ${productModelManu}
  </text>

  <!-- Device Title -->
  <text x="${textX}" y="115" font-family="Galano Grotesque, sans-serif" font-size="25" font-weight="700" fill="black">
    ${productModelName}
  </text>

  <!-- Product IMEI -->
  ${
        imei
            ? `<text x="${textX}" y="140" font-family="monospace, sans-serif" font-size="14" fill="black">S/N: ${imei}</text>`
            : ''
    }

  <line x1="${textX}" y1="180" x2="${textRight}" y2="180" stroke="black" stroke-width="1" />

  <!-- Short URL -->
  <text x="${textX}" y="215" font-family="monospace, sans-serif" font-size="26" fill="black">
    ${new URL(env.appShortUrl).host}/${content.shortPath}/${productId}
  </text>
</svg>
    `.trim();
}

interface LocationLabelContent {
    name: string;
    type?: string;
    slug: string;
    encodedId: string;
    targetUrl: string;
}

function renderLocationLabelContent(content: LocationLabelContent, context: LabelRenderContext): string {
    return context.layout === MEDIUM_LABEL_LAYOUT
        ? renderMediumLocationLabel(content, context)
        : renderSmallLocationLabel(content, context);
}

function renderSmallLocationLabel(content: LocationLabelContent, context: LabelRenderContext): string {
    const {widthDots, heightDots} = context.layout;
    const locationName = escapeXml(truncateText(content.name, 20, 17));
    const locationType = content.type ? escapeXml(truncateText(content.type.toUpperCase(), 24, 21)) : '';
    const locationId = escapeXml(truncateText(content.encodedId, 17, 14));
    const locationSlug = escapeXml(content.slug);

    const qrMargin = 8;
    const qrSize = Math.max(heightDots - qrMargin * 2, 60);
    const qrX = qrMargin;
    const qrY = qrMargin;
    const qrSvgBlock = renderQrCodeSvg(content.targetUrl, qrX, qrY, qrSize);

    const textX = qrX + qrSize + 10;
    const textRight = widthDots - 8;
    const logoHeight = 16;
    const logoWidth = Math.round(logoHeight * (icon.width / icon.height));
    const logoSvg = context.renderMuseumLogo(textX, 8, logoHeight, logoWidth);
    const brandingTextX = textX + logoWidth + 6;

    return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${widthDots} ${heightDots}" width="${widthDots}" height="${heightDots}">
  <rect width="${widthDots}" height="${heightDots}" fill="white" />
  <rect x="4" y="4" width="${widthDots - 8}" height="${heightDots - 8}" fill="none" />

  <!-- Location QR code -->
  <!-- This is intentional - we want these to be obviously scannable by people, and differentiated from Products. -->
  ${qrSvgBlock}

  <!-- Compact Header / Branding with Museum Logo -->
  ${logoSvg}
  <text x="${brandingTextX}" y="21" font-family="Galano Grotesque, sans-serif" font-size="18" font-weight="700" fill="black" letter-spacing="0.5">
    Mobile Phone Museum
  </text>
  <line x1="${textX}" y1="28" x2="${textRight}" y2="28" stroke="black" stroke-width="1" />

  ${locationType ? `<text x="${textRight}" y="50"  text-anchor="end" font-family="monospace, sans-serif" font-weight="bolder" font-size="20" fill="black">${locationType}</text>` : ''}

  <text x="${textX}" y="75" font-family="Galano Grotesque, sans-serif" font-size="16" font-weight="700" fill="black">
    ${locationName}
  </text>
  
  <text x="${textX}" y="98" font-family="monospace, sans-serif" font-size="13" fill="black">${locationSlug}</text>

  <line x1="${textX}" y1="110" x2="${textRight}" y2="110" stroke="black" stroke-width="1" />

  <!-- Short URL -->
  <text x="${textX}" y="140" font-family="monospace, sans-serif" font-size="22" fill="black">
    ${new URL(env.appShortUrl).host}/loc/${locationId}
  </text>
</svg>
    `.trim();
}

function renderMediumLocationLabel(content: LocationLabelContent, context: LabelRenderContext): string {
    const {widthDots, heightDots} = context.layout;
    const locationName = escapeXml(truncateText(content.name, 30, 27));
    const locationType = content.type ? escapeXml(truncateText(content.type.toUpperCase(), 23, 20)) : '';
    const locationId = escapeXml(truncateText(content.encodedId, 21, 18));
    const locationSlug = escapeXml(content.slug);

    const margin = 12;
    const headerLineY = 44;
    const qrY = headerLineY + 8;
    const qrSize = heightDots - qrY - margin;
    const qrSvgBlock = renderQrCodeSvg(content.targetUrl, margin, qrY, qrSize);

    const textX = margin + qrSize + 16;
    const textRight = widthDots - margin - 5;
    const logoHeight = 24;
    const logoWidth = Math.round(logoHeight * (icon.width / icon.height));
    const logoSvg = context.renderMuseumLogo(margin, 10, logoHeight, logoWidth);
    const brandingTextX = margin + logoWidth + 8;

    return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${widthDots} ${heightDots}" width="${widthDots}" height="${heightDots}">
  <rect width="${widthDots}" height="${heightDots}" fill="white" />

  <!-- Header / Branding with Museum Logo -->
  ${logoSvg}
  <text x="${brandingTextX}" y="29" font-family="Galano Grotesque, sans-serif" font-size="18" font-weight="700" fill="black" letter-spacing="1">
    Mobile Phone Museum
  </text>
  ${locationType ? `<text x="${textRight}" y="29" text-anchor="end" font-family="monospace, sans-serif" font-weight="bolder" font-size="24" fill="black">${locationType}</text>` : ''}
  <line x1="${margin}" y1="${headerLineY}" x2="${textRight}" y2="${headerLineY}" stroke="black" stroke-width="1" />

  <!-- Location QR code -->
  <!-- This is intentional - we want these to be obviously scannable by people, and differentiated from Products. -->
  ${qrSvgBlock}

  <text x="${textX}" y="80" font-family="Galano Grotesque, sans-serif" font-size="30" font-weight="700" fill="black">
    ${locationName}
  </text>

  <text x="${textX}" y="120" font-family="monospace, sans-serif" font-size="20" fill="black">${locationSlug}</text>

  <line x1="${textX}" y1="180" x2="${textRight}" y2="180" stroke="black" stroke-width="1" />

  <!-- Short URL -->
  <text x="${textX}" y="215" font-family="monospace, sans-serif" font-size="26" fill="black">
    ${new URL(env.appShortUrl).host}/loc/${locationId}
  </text>
</svg>
    `.trim();
}

export interface ProductLabelItem {
    id: string;
    imei?: string | null;
    model_id?: {
        name?: string | null;
        display_name?: string | null;
        brand_id?: { name?: string | null } | null;
    } | null;
}

export interface AssetLabelItem {
    id: string;
    name?: string | null;
    type?: string | null;
    serial?: string | null;
    product?: {
        model_id?: { name?: string | null } | null;
    } | null;
}

export interface LocationLabelItem {
    id: string;
    name?: string | null;
    type?: string | null;
    slug?: string | null;
}

// Assets share the product layout: `manufacturer` holds the linked model and asset type, `modelName` its name and `imei` its serial.
interface ProductLabelContent {
    manufacturer: string;
    modelName: string;
    imei?: string;
    encodedId: string;
    shortPath: 'pr' | 'a';
    targetUrl: string;
}

export const productLabelTemplate: LabelTemplate<ProductLabelItem, ProductLabelContent> = {
    supportedSizes: ['small_50x20', 'small_45x20', 'medium_70x30'],
    displayName: (item) => item.model_id?.display_name || item.model_id?.name || item.id,
    getContent: (item) => {
        const encodedId = encodeURIComponent(item.id);
        return {
            manufacturer: item.model_id?.brand_id?.name || '',
            modelName: item.model_id?.name || 'MPM Asset',
            imei: item.imei || undefined,
            encodedId,
            shortPath: 'pr',
            targetUrl: `${env.appShortUrl}/pr/${encodedId}`,
        };
    },
    render: renderProductLabelContent,
};

function getAssetHeading(item: AssetLabelItem): string {
    const type = item.type?.trim();
    const modelName = item.product?.model_id?.name?.trim();
    if (modelName && type) return `${modelName} → ${type}`;
    return type || 'Asset';
}

export const assetLabelTemplate: LabelTemplate<AssetLabelItem, ProductLabelContent> = {
    supportedSizes: ['small_50x20', 'small_45x20', 'medium_70x30'],
    displayName: (item) => item.name?.trim() || item.id,
    getContent: (item) => {
        const encodedId = encodeURIComponent(item.id);
        return {
            manufacturer: getAssetHeading(item),
            modelName: item.name?.trim() || 'MPM Asset',
            imei: item.serial?.trim() || undefined,
            encodedId,
            shortPath: 'a',
            targetUrl: `${env.appShortUrl}/a/${encodedId}`,
        };
    },
    render: renderProductLabelContent,
};

export const locationLabelTemplate: LabelTemplate<LocationLabelItem, LocationLabelContent> = {
    supportedSizes: ['small_50x20', 'small_45x20', 'medium_70x30'],
    displayName: (item) => item.name?.trim() || item.id || 'Unnamed location',
    getContent: (item) => {
        const encodedId = encodeURIComponent(item.id);
        return {
            name: item.name?.trim() || 'Unnamed location',
            type: item.type?.trim() || undefined,
            slug: item.slug?.trim() || 'UNKNOWN',
            encodedId,
            targetUrl: `${env.appShortUrl}/loc/${encodedId}`,
        };
    },
    render: renderLocationLabelContent,
};

function renderLabelSvgAtSize<T, Content>(
    item: T,
    template: LabelTemplate<T, Content>,
    labelSize: LabelSize,
): string {
    const {widthDots, heightDots, layout} = LABEL_DIMENSIONS[labelSize];
    const layoutSvg = template.render(template.getContent(item), createRenderContext(labelSize));
    if (widthDots === layout.widthDots && heightDots === layout.heightDots) {
        return layoutSvg;
    }

    // Scale the layout uniformly so barcodes stay square, centred on the target label.
    return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${widthDots} ${heightDots}" width="${widthDots}" height="${heightDots}">
  <rect width="${widthDots}" height="${heightDots}" fill="white" />
  ${layoutSvg.replace(/ width="\d+" height="\d+"/, ` width="${widthDots}" height="${heightDots}"`)}
</svg>
    `.trim();
}

export async function generateLabelSvg<T, Content>(
    item: T,
    template: LabelTemplate<T, Content>,
    options: PrintOptions = {},
): Promise<string> {
    const labelSize = resolveLabelSize(template, options.labelSize);
    const svg = renderLabelSvgAtSize(item, template, labelSize);
    const fontFaceStyles = await createLabelFontFaceStyles();
    const rootTagEnd = svg.indexOf('>');
    return `${svg.slice(0, rootTagEnd + 1)}<defs><style>${fontFaceStyles}</style></defs>${svg.slice(rootTagEnd + 1)}`;
}

/**
 * Builds a printable label document for WebZLP.
 */
export async function buildLabelDocument<T, Content>(
    item: T,
    template: LabelTemplate<T, Content>,
    options: PrintOptions = {},
): Promise<IDocument> {
    const labelSize = resolveLabelSize(template, options.labelSize);
    const dimensions = LABEL_DIMENSIONS[labelSize];
    const builder = new LabelDocumentBuilder();

    builder.startNewLabel();
    // The printer otherwise keeps the print width of whatever label it printed last; length comes from gap sensing
    builder.andThen(new SetLabelDimensionsCommand(dimensions.widthDots));
    builder.clearImageBuffer();

    const svg = await generateLabelSvg(item, template, {labelSize});
    await builder.addImageFromSVG(svg, dimensions.widthDots, dimensions.heightDots);

    const copies = options.copies && options.copies > 1 ? options.copies : 1;
    builder.addPrintCmd(copies);

    return builder.finalize();
}

export function buildFeedDocument(): IDocument {
    return ReadyToPrintDocuments.feedLabelDocument;
}
