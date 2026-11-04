import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const qrcodeGenerator = require('qrcode-generator');
const source = await readFile(new URL('./label-templates.ts', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const batchSource = await readFile(new URL('./batch-print.ts', import.meta.url), 'utf8');
const compiledBatch = typescript.transpileModule(batchSource, {
    compilerOptions: {
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;

let barcodeMessages = [];
let failBarcode = false;
let failBrowserBarcode = false;
let lastDocument = null;

class MockLabelDocumentBuilder {
    startNewLabel() {
    }

    clearImageBuffer() {
    }

    async addImageFromSVG(svg, width, height) {
        lastDocument = {svg, width, height, copies: 1};
    }

    addPrintCmd(copies) {
        lastDocument.copies = copies;
    }

    finalize() {
        return lastDocument;
    }
}

const loadedModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'webzlp') {
            return {
                LabelDocumentBuilder: MockLabelDocumentBuilder,
                ReadyToPrintDocuments: {feedLabelDocument: {feed: true}},
            };
        }
        if (specifier === 'datamatrix-svg-ts') {
            return {
                DATAMatrix() {
                    if (failBrowserBarcode) throw new Error('Browser DataMatrix encoding failed');
                    return {
                        setAttribute() {
                        }, outerHTML: '<svg />'
                    };
                },
                encodeToMatrix(message) {
                    barcodeMessages.push(message);
                    if (failBarcode) throw new Error('DataMatrix encoding failed');
                    return {matrix: [[true, false], [false, true]], width: 2, height: 2};
                },
            };
        }
        if (specifier === 'qrcode-generator') return qrcodeGenerator;
        if (specifier === '@/public/icon.svg') return {width: 31, height: 49};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    loadedModule,
    loadedModule.exports,
);

const {
    LABEL_DIMENSIONS,
    buildLabelDocument,
    generateLabelSvg,
    locationLabelTemplate,
    productLabelTemplate,
} = loadedModule.exports;
const loadedBatchModule = {exports: {}};
new Function('module', 'exports', compiledBatch)(loadedBatchModule, loadedBatchModule.exports);
const {processBatchPrint} = loadedBatchModule.exports;

function renderExpectedLocationQr(message) {
    const qrCode = qrcodeGenerator(0, 'M');
    qrCode.addData(message);
    qrCode.make();
    return qrCode
        .createSvgTag({cellSize: 1, margin: 4, scalable: true})
        .replace('<svg ', '<svg x="8" y="8" width="144" height="144" ');
}

const product = {
    id: 'phone/&1',
    imei: '12345',
    model_id: {
        name: 'Model <One>',
        display_name: 'Model One',
        brand_id: {name: 'Brand & Co'},
    },
};

test('product template escapes dynamic text and encodes the product URL', () => {
    barcodeMessages = [];
    const svg = generateLabelSvg(product, productLabelTemplate);

    assert.match(svg, /Brand &amp; Co/);
    assert.match(svg, /Model &lt;One&gt;/);
    assert.match(svg, /i\.mpm\.ax\/pr\/phone%2F%261/);
    assert.doesNotMatch(svg, /Brand & Co|Model <One>/);
    assert.deepEqual(barcodeMessages, ['https://i.mpm.ax/pr/phone%2F%261']);
    assert.equal(productLabelTemplate.displayName(product), 'Model One');
});

test('product template omits an absent IMEI and truncates before escaping', () => {
    const svg = generateLabelSvg({
        id: 'asset-2',
        model_id: {name: 'x'.repeat(22) + '&tail', brand_id: {name: 'Maker'}},
    }, productLabelTemplate);

    assert.doesNotMatch(svg, /IMEI:|S\/N:/);
    assert.match(svg, /x{22}&amp;\.\.\./);
    assert.doesNotMatch(svg, /&amp;tail/);
});

test('location template escapes its details and encodes the location short link', () => {
    barcodeMessages = [];
    const location = {
        id: 'storage/&room',
        name: 'Storage & <Room>',
        type: 'Archive <Wing>',
    };
    const svg = generateLabelSvg(location, locationLabelTemplate);

    assert.match(svg, /Storage &amp; &lt;Room&gt;/);
    assert.match(svg, /ARCHIVE &lt;WING&gt;/);
    assert.match(svg, /i\.mpm\.ax\/loc\/storage%2F%26room/);
    assert.doesNotMatch(svg, /Storage & <Room>|Archive <Wing>/);
    assert.ok(svg.includes(renderExpectedLocationQr('https://i.mpm.ax/loc/storage%2F%26room')));
    assert.match(svg, /<!-- Location QR code -->/);
    assert.deepEqual(barcodeMessages, []);
    assert.equal(locationLabelTemplate.displayName(location), 'Storage & <Room>');
});

test('location template handles nullable fields and truncates label text without truncating barcode data', () => {
    barcodeMessages = [];
    const id = 'a/'.repeat(40);
    const location = {
        id,
        name: `${'N'.repeat(30)} &tail`,
        type: `${'T'.repeat(30)} &tail`,
    };
    const svg = generateLabelSvg(location, locationLabelTemplate);
    const encodedId = encodeURIComponent(id);
    const fullUrl = `https://i.mpm.ax/loc/${encodedId}`;

    assert.match(svg, /N{17}\.\.\./);
    assert.match(svg, /T{21}\.\.\./);
    assert.match(svg, new RegExp(`i\\.mpm\\.ax/loc/${encodedId.slice(0, 14)}\\.\\.\\.`));
    assert.doesNotMatch(svg, /&amp;tail/);
    assert.ok(svg.includes(renderExpectedLocationQr(fullUrl)));
    assert.deepEqual(barcodeMessages, []);

    const unnamedSvg = generateLabelSvg({id: 'loc-2', name: null, type: null}, locationLabelTemplate);
    assert.match(unnamedSvg, /Unnamed location/);
    assert.doesNotMatch(unnamedSvg, /null|undefined/);
    assert.equal(locationLabelTemplate.displayName({id: 'loc-2', name: null}), 'loc-2');
});

test('location template uses the shared document builder and supports only the small label size', async () => {
    const location = {id: 'LOC-12', name: 'Storage Room', type: 'Archive'};
    const svg = generateLabelSvg(location, locationLabelTemplate);
    const document = await buildLabelDocument(location, locationLabelTemplate, {copies: 3});

    assert.match(svg, /Storage Room/);
    assert.match(svg, /ARCHIVE/);
    assert.equal(document.svg, svg);
    assert.equal(document.width, LABEL_DIMENSIONS.small_47x20.widthDots);
    assert.equal(document.height, LABEL_DIMENSIONS.small_47x20.heightDots);
    assert.equal(document.copies, 3);
    assert.throws(
        () => generateLabelSvg(location, locationLabelTemplate, {labelSize: 'large_100x150'}),
        /does not support label size/,
    );
});

test('unsupported sizes and DataMatrix failures are surfaced', () => {
    assert.throws(
        () => generateLabelSvg(product, productLabelTemplate, {labelSize: 'large_100x150'}),
        /does not support label size/,
    );

    failBarcode = true;
    try {
        let error;
        try {
            generateLabelSvg(product, productLabelTemplate);
        } catch (caught) {
            error = caught;
        }
        assert.ok(error instanceof Error);
        assert.match(error.message, /Failed to generate DataMatrix SVG/);
        assert.match(error.cause.message, /DataMatrix encoding failed/);
    } finally {
        failBarcode = false;
    }
});

test('location QR encoding failures are surfaced', () => {
    assert.throws(
        () => generateLabelSvg({id: 'x'.repeat(5000)}, locationLabelTemplate),
        (error) => error.message === 'Failed to generate QR code SVG.' && Boolean(error.cause),
    );
});

test('browser DataMatrix failures are surfaced to the preview renderer', () => {
    const originalDocument = globalThis.document;
    globalThis.document = {};
    failBrowserBarcode = true;
    let error;
    try {
        generateLabelSvg(product, productLabelTemplate);
    } catch (caught) {
        error = caught;
    } finally {
        failBrowserBarcode = false;
        if (originalDocument === undefined) delete globalThis.document;
        else globalThis.document = originalDocument;
    }

    assert.ok(error instanceof Error);
    assert.match(error.message, /Failed to generate DataMatrix SVG/);
    assert.match(error.cause.message, /Browser DataMatrix encoding failed/);
});

test('batch printing continues after document and transport failures', async () => {
    const sentDocuments = [];
    const errors = [];
    const result = await processBatchPrint(
        [1, 2, 3, 4],
        async (item) => {
            if (item === 2) throw new Error('Document rendering failed');
            return {item};
        },
        async (document) => {
            if (document.item === 3) throw new Error('Printer transport failed');
            sentDocuments.push(document.item);
        },
        (error) => errors.push(error.message),
    );

    assert.deepEqual(result, {success: 2, failed: 2});
    assert.deepEqual(sentDocuments, [1, 4]);
    assert.deepEqual(errors, ['Document rendering failed', 'Printer transport failed']);
});