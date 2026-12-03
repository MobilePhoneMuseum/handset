import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import typescript from 'typescript';
import {chromium} from 'playwright';

const require = createRequire(import.meta.url);
const qrcodeGenerator = require('qrcode-generator');
const fontSource = await readFile(new URL('./label-fonts.ts', import.meta.url), 'utf8');
const templateSource = await readFile(new URL('./label-templates.ts', import.meta.url), 'utf8');
const compilerOptions = {
    esModuleInterop: true,
    module: typescript.ModuleKind.CommonJS,
    target: typescript.ScriptTarget.ES2020,
};
const compiledFonts = typescript.transpileModule(fontSource, {compilerOptions}).outputText;
const compiledTemplates = typescript.transpileModule(templateSource, {compilerOptions}).outputText;
const fontsModule = {exports: {}};
new Function('module', 'exports', compiledFonts)(fontsModule, fontsModule.exports);

globalThis.fetch = async (path) => {
    const fontBytes = await readFile(new URL(`../../public${String(path)}`, import.meta.url));
    const bytes = Uint8Array.from(fontBytes);
    return {
        ok: true,
        arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    };
};

const templatesModule = {exports: {}};
new Function('require', 'module', 'exports', compiledTemplates)(
    (specifier) => {
        if (specifier === 'webzlp') return {
            LabelDocumentBuilder: class {
            }, ReadyToPrintDocuments: {}
        };
        if (specifier === 'datamatrix-svg-ts') {
            return {
                DATAMatrix: () => ({
                    setAttribute() {
                    }, outerHTML: '<svg />'
                }),
                encodeToMatrix: () => ({matrix: [[true, false], [false, true]], width: 2, height: 2}),
            };
        }
        if (specifier === 'qrcode-generator') return qrcodeGenerator;
        if (specifier === '@/public/icon.svg') return {width: 31, height: 49};
        if (specifier === './label-fonts') return fontsModule.exports;
        if (specifier === '@/lib/env') return {appShortUrl: 'https://i.mpm.ax'};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    templatesModule,
    templatesModule.exports,
);

const {generateLabelSvg, locationLabelTemplate, productLabelTemplate} = templatesModule.exports;
const productSvg = await generateLabelSvg({
    id: 'browser-product',
    model_id: {
        name: 'Équipement Téléphonique Très Long Model Name',
        brand_id: {name: 'Múseum Électronique Internationale'},
    },
}, productLabelTemplate);
const locationSvg = await generateLabelSvg({
    id: 'browser-location',
    name: 'Réserve Téléphonique Internationale Zone 4',
    type: 'Collection Wing',
    slug: 'réserve-téléphone',
}, locationLabelTemplate);

function genericFontControl(svg) {
    return svg
        .replace(/<defs><style>[\s\S]*?<\/style><\/defs>/, '')
        .replaceAll('Galano Grotesque, sans-serif', 'sans-serif');
}

async function inlineFontMetrics(page, svg, weight, size, samples) {
    await page.setContent(`<!doctype html><html><body style="margin:0">${svg}</body></html>`);
    return page.evaluate(async ({weight, size, samples, genericSvg}) => {
        const svg = document.querySelector('body > svg');
        const genericContainer = document.createElement('div');
        genericContainer.style.cssText = 'position:absolute;left:-10000px;top:0';
        genericContainer.innerHTML = genericSvg;
        document.body.append(genericContainer);
        const genericRoot = genericContainer.querySelector('svg');
        const results = [];

        for (const sample of samples) {
            const font = `${weight} ${size}px "Galano Grotesque"`;
            await document.fonts.load(font, sample.text);
            const actual = [...svg.querySelectorAll('text')].find((text) => text.textContent.trim() === sample.text);
            const generic = [...genericRoot.querySelectorAll('text')].find((text) => text.textContent.trim() === sample.text);
            if (!actual || !generic) throw new Error(`Could not find inline text sample: ${sample.text}`);
            results.push({
                loaded: document.fonts.check(font, sample.text),
                text: sample.text,
                actualWidth: actual.getComputedTextLength(),
                genericWidth: generic.getComputedTextLength(),
                textX: actual.getBBox().x,
                fits: actual.getBBox().x + actual.getBBox().width <= sample.maxRight,
            });
        }
        return results;
    }, {weight, size, samples, genericSvg: genericFontControl(svg)});
}

async function imageRasterDifferences(page, svg, regions) {
    return page.evaluate(async ({svg, controlSvg, regions}) => {
        async function rasterize(source) {
            const image = new Image();
            image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
            await image.decode();
            const canvas = document.createElement('canvas');
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0);
            return {
                width: canvas.width,
                height: canvas.height,
                pixels: context.getImageData(0, 0, canvas.width, canvas.height).data
            };
        }

        function countDifferentPixels(left, right, region) {
            let count = 0;
            const xEnd = Math.min(region.x + region.width, left.width);
            const yEnd = Math.min(region.y + region.height, left.height);
            for (let y = region.y; y < yEnd; y++) {
                for (let x = region.x; x < xEnd; x++) {
                    const offset = (y * left.width + x) * 4;
                    if ([0, 1, 2, 3].some((channel) => Math.abs(left.pixels[offset + channel] - right.pixels[offset + channel]) > 8)) {
                        count++;
                    }
                }
            }
            return count;
        }

        const actual = await rasterize(svg);
        const generic = await rasterize(controlSvg);
        return Object.fromEntries(Object.entries(regions).map(([name, region]) => [name, countDifferentPixels(actual, generic, region)]));
    }, {svg, controlSvg: genericFontControl(svg), regions});
}

test('Galano fonts load in inline SVG and remain embedded through Chromium image rasterization', {timeout: 60000}, async () => {
    const browser = await chromium.launch({headless: true});
    try {
        const page = await browser.newPage({viewport: {width: 406, height: 180}, deviceScaleFactor: 1});
        const productMetrics = await inlineFontMetrics(page, productSvg, 400, 15, [
            {text: 'Múseum Électronique Int...', maxRight: 398},
        ]);
        const productBoldMetrics = await inlineFontMetrics(page, productSvg, 700, 18, [
            {text: 'Équipement Téléphoniq...', maxRight: 398},
        ]);
        const locationMetrics = await inlineFontMetrics(page, locationSvg, 700, 16, [
            {text: 'Réserve Téléphoni...', maxRight: 398},
        ]);

        for (const metrics of [...productMetrics, ...productBoldMetrics, ...locationMetrics]) {
            assert.equal(metrics.loaded, true, 'the embedded Galano face should load in inline SVG');
            assert.notEqual(metrics.actualWidth, metrics.genericWidth, 'inline text should not silently use the generic-font control');
            assert.equal(metrics.fits, true, `representative long accented text should fit within the label width: ${JSON.stringify(metrics)}`);
        }

        const productRaster = await imageRasterDifferences(page, productSvg, {
            regular: {x: 150, y: 30, width: 256, height: 24},
            bold: {x: 150, y: 57, width: 256, height: 25},
        });
        const locationRaster = await imageRasterDifferences(page, locationSvg, {
            bold: {x: 150, y: 58, width: 256, height: 24},
        });

        assert.ok(productRaster.regular > 0, 'SVG image rasterization should use the embedded regular face');
        assert.ok(productRaster.bold > 0, 'SVG image rasterization should use the embedded bold face');
        assert.ok(locationRaster.bold > 0, 'location SVG image rasterization should use the embedded bold face');
    } finally {
        await browser.close();
    }
});