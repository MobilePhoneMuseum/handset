import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test, {mock} from 'node:test';
import typescript from 'typescript';

const webzlp = await import('webzlp');
const {BitmapGRF, LabelDocumentBuilder, ReadyToPrintDocuments} = webzlp;

const ZD420 = {
    deviceType: 'printer',
    uid: 'usb#vid_0a5f&pid_0120#D0J200600437#bus_002#addr_001#model_ZTC ZD420-203dpi ZPL',
    provider: 'com.zebra.ds.webdriver.desktop.provider.DefaultDeviceProvider',
    name: 'ZD420-203dpi ZPL (D0J200600437)',
    connection: 'usb',
    version: 5,
    manufacturer: 'Zebra Technologies',
};

function status({offline = false, message = 'Ready'} = {}) {
    return {offline, isPrinterReady: () => !offline && message === 'Ready', getMessage: () => message};
}

/** Stands in for browserprint-es, recording what would be sent to Browser Print. */
const browserPrint = {
    available: true,
    devices: [ZD420],
    statuses: [],
    sent: [],
    sendError: null,
    reset() {
        this.available = true;
        this.devices = [ZD420];
        this.statuses = [];
        this.sent = [];
        this.sendError = null;
    },
};

class FakeDevice {
    constructor(fields) {
        Object.assign(this, fields);
    }

    sendAsync = async (data) => {
        if (browserPrint.sendError) throw browserPrint.sendError;
        browserPrint.sent.push(data);
        return '';
    };
}

class FakePrinter {
    constructor(device) {
        this.device = device;
    }

    getStatusAsync = async () => {
        const next = browserPrint.statuses.shift() ?? status();
        if (next instanceof Error || typeof next === 'string') throw next;
        if (next === 'hang') return new Promise(() => {
        });
        return next;
    };

    getInfo = (success) => success({model: 'ZD420-200dpi', firmware: 'V84.20.21Z'});
}

const fakeModule = {
    __esModule: true,
    default: {
        getApplicationConfigurationAsync: async () => {
            if (browserPrint.available === 'hang') return new Promise(() => {
            });
            if (!browserPrint.available) throw '';
            return {application: {version: '1.3.2.489'}};
        },
        getLocalDevicesAsync: async () => ({printer: browserPrint.devices.map((fields) => new FakeDevice(fields))}),
    },
    Printer: FakePrinter,
};

const source = await readFile(new URL('./browser-print.ts', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2022,
    },
}).outputText;
const transportModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'browserprint-es') return fakeModule;
        if (specifier === 'webzlp') return webzlp;
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    transportModule,
    transportModule.exports,
);
const {browserPrintTransport, compileToZpl} = transportModule.exports;

// The transport only runs in the browser, and polls only while the page is visible
globalThis.window = {};
globalThis.document = {visibilityState: 'visible'};

function labelDocument(copies) {
    const image = new BitmapGRF(Uint8Array.from({length: 64}, (_, i) => i * 4), 32, 16, 4, {
        width: 32, height: 16, paddingTop: 0, paddingRight: 0, paddingBottom: 0, paddingLeft: 0,
    });
    const builder = new LabelDocumentBuilder();
    builder.startNewLabel();
    builder.clearImageBuffer();
    builder.addImageFromGRF(image);
    builder.addPrintCmd(copies);
    return builder.finalize();
}

test.beforeEach(() => browserPrint.reset());
test.afterEach(() => mock.timers.reset());

test('is available when Browser Print answers, and not when it fails or never answers', async () => {
    assert.equal(await browserPrintTransport.isAvailable(), true);

    browserPrint.available = false;
    assert.equal(await browserPrintTransport.isAvailable(), false);

    mock.timers.enable({apis: ['setTimeout']});
    browserPrint.available = 'hang';
    const pending = browserPrintTransport.isAvailable();
    await new Promise(setImmediate);
    mock.timers.tick(3000);
    assert.equal(await pending, false);
});

test('lists the printers Browser Print can see', async () => {
    browserPrint.devices = [ZD420, {...ZD420, uid: '', name: 'Incomplete'}];
    assert.deepEqual(await browserPrintTransport.listDevices(), [{
        connection: 'browserprint',
        id: ZD420.uid,
        name: ZD420.name,
        details: [
            {label: 'Connection', value: 'USB'},
            {label: 'Manufacturer', value: 'Zebra Technologies'},
        ],
    }]);
});

test('connects by id, reading the model and firmware', async () => {
    const connection = await browserPrintTransport.connect({id: ZD420.uid, name: ZD420.name});
    assert.deepEqual(connection.device.details, [
        {label: 'Connection', value: 'USB'},
        {label: 'Manufacturer', value: 'Zebra Technologies'},
        {label: 'Model', value: 'ZD420-200dpi'},
        {label: 'Firmware', value: 'V84.20.21Z'},
    ]);
    await connection.dispose();
});

test('reconnects by name when a replugged USB printer gets a new id', async () => {
    browserPrint.devices = [{...ZD420, uid: ZD420.uid.replace('addr_001', 'addr_004')}];
    const connection = await browserPrintTransport.connect({id: ZD420.uid, name: ZD420.name});
    assert.equal(connection.device.id, browserPrint.devices[0].uid);
    await connection.dispose();
});

test('refuses to connect to a missing or offline printer', async () => {
    await assert.rejects(
        browserPrintTransport.connect({id: 'gone', name: 'Front desk'}),
        /Browser Print can't see Front desk/,
    );

    browserPrint.statuses = [status({offline: true, message: 'Offline'})];
    await assert.rejects(browserPrintTransport.connect({id: ZD420.uid, name: ZD420.name}), /is offline/);

    browserPrint.statuses = ['Unauthorized device detected'];
    await assert.rejects(
        browserPrintTransport.connect({id: ZD420.uid, name: ZD420.name}),
        /Could not reach ZD420-203dpi ZPL \(D0J200600437\): Unauthorized device detected/,
    );
});

test('reports why the printer is not ready', async () => {
    const connection = await browserPrintTransport.connect({id: ZD420.uid, name: ZD420.name});
    browserPrint.statuses = [status({message: 'Paper Out'})];
    await assert.rejects(connection.ensureReady(), {message: `${ZD420.name} is not ready: Paper Out.`});
    await connection.ensureReady();
    await connection.dispose();
});

test('sends labels as ASCII ZPL without the status query WebZLP adds after printing', async () => {
    const connection = await browserPrintTransport.connect({id: ZD420.uid, name: ZD420.name});
    await connection.send(labelDocument(2));

    assert.equal(browserPrint.sent.length, 1);
    const [zpl] = browserPrint.sent;
    assert.match(zpl, /^[\x09\x0a\x0d\x20-\x7e]*$/);
    assert.match(zpl, /\^XA\^FO0,0\^GFA,64,64,4,[^^]+\^FS/);
    assert.match(zpl, /\^PQ2,/);
    assert.doesNotMatch(zpl, /~HS/);
    await connection.dispose();
});

test('sets the print width inside the label format', () => {
    const document = new LabelDocumentBuilder()
        .startNewLabel()
        .andThen(new webzlp.SetLabelDimensionsCommand(560))
        .addPrintCmd(1)
        .finalize();
    assert.match(compileToZpl(document), /\^XA\^PW560[\s\S]*\^PQ1,[\s\S]*\^XZ/);
});

test('compiles the ready-made feed document to ZPL', () => {
    const zpl = compileToZpl(ReadyToPrintDocuments.feedLabelDocument);
    assert.match(zpl, /\^XA[\s\S]*\^PQ1,[\s\S]*\^XZ/);
    assert.doesNotMatch(zpl, /~HS/);
});

test('reports failed sends with the reason Browser Print gave', async () => {
    const connection = await browserPrintTransport.connect({id: ZD420.uid, name: ZD420.name});
    browserPrint.sendError = 'Failed to write to device: null';
    await assert.rejects(connection.send(ReadyToPrintDocuments.feedLabelDocument), {
        message: `Could not send to ${ZD420.name}: Failed to write to device: null`,
    });
    await connection.dispose();
});

test('reports the printer lost after two failed status checks in a row', async () => {
    const connection = await browserPrintTransport.connect({id: ZD420.uid, name: ZD420.name});
    mock.timers.enable({apis: ['setTimeout']});
    let lost = 0;
    connection.watch(() => lost++);

    const poll = async () => {
        mock.timers.tick(15000);
        for (let i = 0; i < 5; i++) await new Promise(setImmediate);
    };
    browserPrint.statuses = ['Unauthorized device detected', status(), status({offline: true}), 'timeout'];
    await poll();
    await poll();
    assert.equal(lost, 0, 'a good check resets the count');
    await poll();
    await poll();
    assert.equal(lost, 1);
    await poll();
    assert.equal(lost, 1, 'only reported once');
    await connection.dispose();
});

test('stops polling once watching stops', async () => {
    const connection = await browserPrintTransport.connect({id: ZD420.uid, name: ZD420.name});
    mock.timers.enable({apis: ['setTimeout']});
    let lost = 0;
    const stop = connection.watch(() => lost++);
    stop();
    browserPrint.statuses = ['down', 'down', 'down'];
    for (let i = 0; i < 3; i++) {
        mock.timers.tick(15000);
        await new Promise(setImmediate);
    }
    assert.equal(lost, 0);
    assert.equal(browserPrint.statuses.length, 3, 'no status checks were made');
    await connection.dispose();
});
