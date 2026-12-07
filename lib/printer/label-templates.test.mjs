import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const qrcodeGenerator = require('qrcode-generator');
const source = await readFile(new URL('./label-templates.ts', import.meta.url), 'utf8');
const fontSource = await readFile(new URL('./label-fonts.ts', import.meta.url), 'utf8');
const compiledFont = typescript.transpileModule(fontSource, {
    compilerOptions: {
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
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
let fontFetches = [];
let failedFontPath = null;
let activeLabelFontsModule = loadLabelFontsModule();
const labelFontsModule = {
    createLabelFontFaceStyles: (...args) => activeLabelFontsModule.createLabelFontFaceStyles(...args),
};

globalThis.fetch = async (path) => {
    const fontPath = String(path);
    fontFetches.push(fontPath);
    if (fontPath === failedFontPath) return {ok: false, status: 503};
    const bytes = fontPath.includes('Bold') ? [7, 8, 9] : [1, 2, 3];
    return {ok: true, arrayBuffer: async () => Uint8Array.from(bytes).buffer};
};

function loadLabelFontsModule() {
    const fontExports = {};
    new Function('exports', compiledFont)(fontExports);
    return fontExports;
}

class MockSetLabelDimensionsCommand {
    constructor(widthInDots) {
        this.widthInDots = widthInDots;
    }
}

class MockLabelDocumentBuilder {
    commands = [];

    startNewLabel() {
    }

    andThen(...commands) {
        this.commands.push(...commands);
        return this;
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
        lastDocument.commands = this.commands;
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
                SetLabelDimensionsCommand: MockSetLabelDimensionsCommand,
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
        if (specifier === '@/lib/env') return {appShortUrl: 'https://i.mpm.ax'};
        if (specifier === './label-fonts') return labelFontsModule;
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    loadedModule,
    loadedModule.exports,
);

const {
    LABEL_DIMENSIONS,
    MEDIUM_LABEL_LAYOUT,
    SMALL_LABEL_LAYOUT,
    assetLabelTemplate,
    buildLabelDocument,
    generateLabelSvg,
    locationLabelTemplate,
    productLabelTemplate,
    selectSupportedLabelSize,
} = loadedModule.exports;
const loadedBatchModule = {exports: {}};
new Function('module', 'exports', compiledBatch)(loadedBatchModule, loadedBatchModule.exports);
const {processBatchPrint} = loadedBatchModule.exports;
let testQueue = Promise.resolve();

function serialTest(name, callback) {
    test(name, async () => {
        const previousTest = testQueue;
        let releaseTest;
        testQueue = new Promise((resolve) => {
            releaseTest = resolve;
        });
        await previousTest;
        try {
            await callback();
        } finally {
            releaseTest();
        }
    });
}

function renderExpectedLocationQr(message) {
    const qrCode = qrcodeGenerator(0, 'M');
    qrCode.addData(message);
    qrCode.make();
    return qrCode
        .createSvgTag({cellSize: 1, margin: 0, scalable: true})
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

serialTest('product template embeds cached regular and bold fonts and escapes dynamic text', async () => {
    barcodeMessages = [];
    fontFetches = [];
    const svg = await generateLabelSvg(product, productLabelTemplate);

    assert.match(svg, /@font-face\{font-family:'Galano Grotesque';font-style:normal;font-weight:400;/);
    assert.match(svg, /@font-face\{font-family:'Galano Grotesque';font-style:normal;font-weight:700;/);
    assert.match(svg, /data:font\/otf;base64,AQID/);
    assert.match(svg, /data:font\/otf;base64,BwgJ/);
    assert.match(svg, /font-family="Galano Grotesque, sans-serif" font-size="14" font-weight="700"/);
    assert.match(svg, /font-family="Galano Grotesque, sans-serif" font-size="15" font-weight="400"/);
    assert.match(svg, /font-family="monospace, sans-serif" font-size="22"/);
    assert.match(svg, /Brand &amp; Co/);
    assert.match(svg, /Model &lt;One&gt;/);
    assert.match(svg, /i\.mpm\.ax\/pr\/phone%2F%261/);
    assert.doesNotMatch(svg, /Brand & Co|Model <One>/);
    assert.deepEqual(barcodeMessages, ['https://i.mpm.ax/pr/phone%2F%261']);
    assert.deepEqual(fontFetches, ['/fonts/GalanoGrotesqueRegular.otf', '/fonts/GalanoGrotesqueBold.otf']);
    assert.equal(productLabelTemplate.displayName(product), 'Model One');
});

serialTest('product template omits an absent IMEI and truncates before escaping', async () => {
    const svg = await generateLabelSvg({
        id: 'asset-2',
        model_id: {name: 'x'.repeat(20) + '&tail', brand_id: {name: 'Maker'}},
    }, productLabelTemplate);

    assert.doesNotMatch(svg, /IMEI:|S\/N:/);
    assert.match(svg, /x{20}&amp;\.\.\./);
    assert.doesNotMatch(svg, /&amp;tail/);
});

serialTest('asset template shows type, name and serial and encodes the asset short link', async () => {
    barcodeMessages = [];
    const asset = {id: 'kit/&2', name: ' Lighting <Kit> ', type: 'Display & Case', serial: 'SN-9'};

    for (const labelSize of ['small_50x20', 'medium_70x30']) {
        barcodeMessages = [];
        const svg = await generateLabelSvg(asset, assetLabelTemplate, {labelSize});

        assert.match(svg, /Display &amp; Case/);
        assert.match(svg, /Lighting &lt;Kit&gt;/);
        assert.match(svg, /S\/N: SN-9/);
        assert.match(svg, /i\.mpm\.ax\/a\/kit%2F%262/);
        assert.doesNotMatch(svg, /\/pr\//);
        assert.deepEqual(barcodeMessages, ['https://i.mpm.ax/a/kit%2F%262']);
    }
    assert.equal(assetLabelTemplate.displayName(asset), 'Lighting <Kit>');
});

serialTest('asset template prefixes the type with the linked product model', async () => {
    const asset = {id: '8', name: 'Charger', type: 'Power Supply', product: {model_id: {name: '3310'}}};
    const svg = await generateLabelSvg(asset, assetLabelTemplate);

    assert.match(svg, /3310 → Power Supply/);
    const untyped = await generateLabelSvg({...asset, type: ' '}, assetLabelTemplate);
    assert.match(untyped, />\s*Asset\s*</);
    assert.doesNotMatch(untyped, /3310/);
});

serialTest('asset template falls back for a missing name, type and serial', async () => {
    const svg = await generateLabelSvg({id: '7', name: '  ', type: null, serial: ''}, assetLabelTemplate);

    assert.match(svg, /MPM Asset/);
    assert.match(svg, />\s*Asset\s*</);
    assert.doesNotMatch(svg, /S\/N:/);
    assert.match(svg, /i\.mpm\.ax\/a\/7/);
    assert.equal(assetLabelTemplate.displayName({id: '7', name: '  '}), '7');
});

serialTest('location template escapes its details and encodes the location short link', async () => {
    barcodeMessages = [];
    const location = {
        id: 'storage/&room',
        name: 'Storage & <Room>',
        type: 'Archive <Wing>',
    };
    const svg = await generateLabelSvg(location, locationLabelTemplate);

    assert.match(svg, /Storage &amp; &lt;Room&gt;/);
    assert.match(svg, /ARCHIVE &lt;WING&gt;/);
    assert.match(svg, /font-family="Galano Grotesque, sans-serif" font-size="16" font-weight="700"/);
    assert.match(svg, /font-family="monospace, sans-serif" font-size="13"/);
    assert.match(svg, /font-family="monospace, sans-serif" font-size="22"/);
    assert.match(svg, /i\.mpm\.ax\/loc\/storage%2F%26room/);
    assert.doesNotMatch(svg, /Storage & <Room>|Archive <Wing>/);
    assert.ok(svg.includes(renderExpectedLocationQr('https://i.mpm.ax/loc/storage%2F%26room')));
    assert.match(svg, /<!-- Location QR code -->/);
    assert.deepEqual(barcodeMessages, []);
    assert.equal(locationLabelTemplate.displayName(location), 'Storage & <Room>');
});

serialTest('location template handles nullable fields and truncates label text without truncating barcode data', async () => {
    barcodeMessages = [];
    const id = 'a/'.repeat(40);
    const location = {
        id,
        name: `${'N'.repeat(30)} &tail`,
        type: `${'T'.repeat(30)} &tail`,
    };
    const svg = await generateLabelSvg(location, locationLabelTemplate);
    const encodedId = encodeURIComponent(id);
    const fullUrl = `https://i.mpm.ax/loc/${encodedId}`;

    assert.match(svg, /N{17}\.\.\./);
    assert.match(svg, /T{21}\.\.\./);
    assert.match(svg, new RegExp(`i\\.mpm\\.ax/loc/${encodedId.slice(0, 14)}\\.\\.\\.`));
    assert.doesNotMatch(svg, /&amp;tail/);
    assert.ok(svg.includes(renderExpectedLocationQr(fullUrl)));
    assert.deepEqual(barcodeMessages, []);

    const unnamedSvg = await generateLabelSvg({id: 'loc-2', name: null, type: null}, locationLabelTemplate);
    assert.match(unnamedSvg, /Unnamed location/);
    assert.doesNotMatch(unnamedSvg, /null|undefined/);
    assert.equal(locationLabelTemplate.displayName({id: 'loc-2', name: null}), 'loc-2');
});

serialTest('location template uses the shared document builder and rejects unsupported label sizes', async () => {
    const location = {id: 'LOC-12', name: 'Storage Room', type: 'Archive'};
    const svg = await generateLabelSvg(location, locationLabelTemplate);
    const document = await buildLabelDocument(location, locationLabelTemplate, {copies: 3});

    assert.match(svg, /Storage Room/);
    assert.match(svg, /ARCHIVE/);
    assert.equal(document.svg, svg);
    assert.equal(document.width, LABEL_DIMENSIONS.small_50x20.widthDots);
    assert.equal(document.height, LABEL_DIMENSIONS.small_50x20.heightDots);
    assert.deepEqual(document.commands.map((c) => c.widthInDots), [LABEL_DIMENSIONS.small_50x20.widthDots]);
    assert.equal(document.copies, 3);
    await assert.rejects(
        generateLabelSvg(location, locationLabelTemplate, {labelSize: 'large_100x150'}),
        /does not support label size/,
    );
});

serialTest('45x20 labels scale the small layout onto the narrower label', async () => {
    for (const [item, template] of [[product, productLabelTemplate], [{
        id: 'LOC-12',
        name: 'Storage Room'
    }, locationLabelTemplate]]) {
        const fullSizeSvg = await generateLabelSvg(item, template, {labelSize: 'small_50x20'});
        const svg = await generateLabelSvg(item, template, {labelSize: 'small_45x20'});
        const document = await buildLabelDocument(item, template, {labelSize: 'small_45x20'});
        const {widthDots, heightDots} = LABEL_DIMENSIONS.small_45x20;
        const layoutBody = fullSizeSvg.slice(fullSizeSvg.indexOf('</defs>') + '</defs>'.length);

        assert.match(svg, new RegExp(`^<svg [^>]*viewBox="0 0 ${widthDots} ${heightDots}" width="${widthDots}" height="${heightDots}">`));
        const layout = SMALL_LABEL_LAYOUT;
        assert.match(svg, new RegExp(`<svg [^>]*viewBox="0 0 ${layout.widthDots} ${layout.heightDots}" width="${widthDots}" height="${heightDots}">`));
        assert.ok(svg.includes(layoutBody));
        assert.equal(document.width, widthDots);
        assert.equal(document.height, heightDots);
        assert.deepEqual(document.commands.map((c) => c.widthInDots), [widthDots]);
    }
});

serialTest('70x30 labels render the medium layout without scaling', async () => {
    const {widthDots, heightDots} = LABEL_DIMENSIONS.medium_70x30;
    assert.equal(LABEL_DIMENSIONS.medium_70x30.layout, MEDIUM_LABEL_LAYOUT);
    assert.deepEqual([MEDIUM_LABEL_LAYOUT.widthDots, MEDIUM_LABEL_LAYOUT.heightDots], [widthDots, heightDots]);

    barcodeMessages = [];
    const productSvg = await generateLabelSvg(product, productLabelTemplate, {labelSize: 'medium_70x30'});
    const productDocument = await buildLabelDocument(product, productLabelTemplate, {labelSize: 'medium_70x30'});

    assert.equal(productSvg.match(/<svg /g).length, 3);
    assert.match(productSvg, new RegExp(`^<svg [^>]*viewBox="0 0 ${widthDots} ${heightDots}" width="${widthDots}" height="${heightDots}">`));
    assert.match(productSvg, /Mobile Phone Museum/);
    assert.match(productSvg, /Brand &amp; Co/);
    assert.match(productSvg, /Model &lt;One&gt;/);
    assert.match(productSvg, /S\/N: 12345/);
    assert.match(productSvg, /i\.mpm\.ax\/pr\/phone%2F%261/);
    assert.deepEqual(new Set(barcodeMessages), new Set(['https://i.mpm.ax/pr/phone%2F%261']));
    assert.equal(productDocument.width, widthDots);
    assert.equal(productDocument.height, heightDots);
    assert.deepEqual(productDocument.commands.map((c) => c.widthInDots), [widthDots]);

    const locationSvg = await generateLabelSvg(
        {id: 'LOC-12', name: 'Storage Room', type: 'Archive', slug: 'store-a'},
        locationLabelTemplate,
        {labelSize: 'medium_70x30'},
    );
    assert.match(locationSvg, new RegExp(`^<svg [^>]*viewBox="0 0 ${widthDots} ${heightDots}"`));
    assert.match(locationSvg, /ARCHIVE/);
    assert.match(locationSvg, /Storage Room/);
    assert.match(locationSvg, /store-a/);
    assert.match(locationSvg, /i\.mpm\.ax\/loc\/LOC-12/);
    assert.match(locationSvg, /<!-- Location QR code -->/);
});

serialTest('medium layout truncates long label text', async () => {
    const productSvg = await generateLabelSvg(
        {id: 'p1', model_id: {name: 'M'.repeat(40), brand_id: {name: 'B'.repeat(40)}}},
        productLabelTemplate,
        {labelSize: 'medium_70x30'},
    );
    assert.match(productSvg, /M{26}\.\.\./);
    assert.match(productSvg, /B{28}\.\.\./);

    const locationSvg = await generateLabelSvg(
        {id: 'x'.repeat(30), name: 'N'.repeat(40), type: 't'.repeat(40)},
        locationLabelTemplate,
        {labelSize: 'medium_70x30'},
    );
    assert.match(locationSvg, /N{27}\.\.\./);
    assert.match(locationSvg, /T{20}\.\.\./);
    assert.match(locationSvg, /i\.mpm\.ax\/loc\/x{18}\.\.\./);
});

serialTest('unsupported sizes and DataMatrix failures are surfaced', async () => {
    await assert.rejects(
        generateLabelSvg(product, productLabelTemplate, {labelSize: 'large_100x150'}),
        /does not support label size/,
    );

    failBarcode = true;
    try {
        await assert.rejects(
            generateLabelSvg(product, productLabelTemplate),
            (error) => error.message === 'Failed to generate DataMatrix SVG.' && error.cause.message === 'DataMatrix encoding failed',
        );
    } finally {
        failBarcode = false;
    }
});

serialTest('location QR encoding failures are surfaced', async () => {
    await assert.rejects(
        generateLabelSvg({id: 'x'.repeat(5000)}, locationLabelTemplate),
        (error) => error.message === 'Failed to generate QR code SVG.' && Boolean(error.cause),
    );
});

serialTest('browser DataMatrix failures are surfaced to the preview renderer', async () => {
    const originalDocument = globalThis.document;
    globalThis.document = {};
    failBrowserBarcode = true;
    try {
        await assert.rejects(
            generateLabelSvg(product, productLabelTemplate),
            (error) => error.message === 'Failed to generate DataMatrix SVG.' && error.cause.message === 'Browser DataMatrix encoding failed',
        );
    } finally {
        failBrowserBarcode = false;
        if (originalDocument === undefined) delete globalThis.document;
        else globalThis.document = originalDocument;
    }

});

serialTest('font requests are cached across concurrent label renders', async () => {
    activeLabelFontsModule = loadLabelFontsModule();
    fontFetches = [];

    await Promise.all([
        generateLabelSvg(product, productLabelTemplate),
        generateLabelSvg({id: 'loc-3', name: 'Storage'}, locationLabelTemplate),
    ]);

    assert.deepEqual(fontFetches, ['/fonts/GalanoGrotesqueRegular.otf', '/fonts/GalanoGrotesqueBold.otf']);
});

serialTest('font loading failures are surfaced and retried on the next render', async () => {
    activeLabelFontsModule = loadLabelFontsModule();
    fontFetches = [];
    failedFontPath = '/fonts/GalanoGrotesqueRegular.otf';

    await assert.rejects(generateLabelSvg(product, productLabelTemplate), /Failed to load label font/);
    await assert.rejects(buildLabelDocument(product, productLabelTemplate), /Failed to load label font/);
    assert.deepEqual(fontFetches, [
        '/fonts/GalanoGrotesqueRegular.otf',
        '/fonts/GalanoGrotesqueBold.otf',
        '/fonts/GalanoGrotesqueRegular.otf',
    ]);

    failedFontPath = null;
    fontFetches = [];
    const svg = await generateLabelSvg(product, productLabelTemplate);
    assert.match(svg, /@font-face/);
    assert.deepEqual(fontFetches, ['/fonts/GalanoGrotesqueRegular.otf']);
});

serialTest('batch document generation uses the shared SVG renderer and reports font failures', async () => {
    activeLabelFontsModule = loadLabelFontsModule();
    failedFontPath = null;
    const sentDocuments = [];
    const errors = [];
    const result = await processBatchPrint(
        [product],
        (item) => buildLabelDocument(item, productLabelTemplate),
        async (document) => sentDocuments.push(document),
        (error) => errors.push(error.message),
    );

    assert.deepEqual(result, {success: 1, failed: 0});
    assert.match(sentDocuments[0].svg, /@font-face/);
    assert.deepEqual(errors, []);

    activeLabelFontsModule = loadLabelFontsModule();
    failedFontPath = '/fonts/GalanoGrotesqueBold.otf';
    const failedResult = await processBatchPrint(
        [product],
        (item) => buildLabelDocument(item, productLabelTemplate),
        async () => {
        },
        (error) => errors.push(error.message),
    );
    failedFontPath = null;

    assert.deepEqual(failedResult, {success: 0, failed: 1});
    assert.match(errors[0], /Failed to load label font/);
});

serialTest('batch printing continues after document and transport failures', async () => {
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
serialTest('selects the first preferred label size the template supports', () => {
    const template = {supportedSizes: ['small_45x20', 'medium_70x30']};

    assert.equal(selectSupportedLabelSize(template, 'medium_70x30'), 'medium_70x30');
    assert.equal(selectSupportedLabelSize(template, null, 'small_50x20', 'medium_70x30'), 'medium_70x30');
    assert.equal(selectSupportedLabelSize(template, 'small_50x20'), 'small_45x20');
    assert.equal(selectSupportedLabelSize(template), 'small_45x20');
    assert.equal(selectSupportedLabelSize({supportedSizes: []}, 'small_50x20'), undefined);
});
