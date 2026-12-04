import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import test from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');

function compile(source, options = {}) {
    return typescript.transpileModule(source, {
        compilerOptions: {
            esModuleInterop: true,
            jsx: typescript.JsxEmit.ReactJSX,
            module: typescript.ModuleKind.CommonJS,
            target: typescript.ScriptTarget.ES2022,
            ...options,
        },
    }).outputText;
}

function load(compiled, dependencies) {
    const loaded = {exports: {}};
    new Function('require', 'module', 'exports', compiled)((specifier) => {
        if (specifier in dependencies) return dependencies[specifier];
        throw new Error(`Unexpected dependency: ${specifier}`);
    }, loaded, loaded.exports);
    return loaded.exports;
}

const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, render, waitFor} = await import('@testing-library/react');

let webUsbSupported;
let savedPrinter;
let service;

function createService() {
    const state = {
        browserPrintAvailable: true,
        browserPrintProbes: 0,
        paired: [],
        picked: null,
        connectError: null,
        readyError: null,
        connects: [],
        sent: [],
        lost: [],
        active: null,
    };
    return Object.assign(state, {
        isAvailable: async (type) => {
            if (type === 'browserprint') state.browserPrintProbes++;
            return state.browserPrintAvailable;
        },
        listDevices: async (type) => (type === 'webusb' ? state.paired : []),
        requestDevice: async () => state.picked,
        connect: async (type, device) => {
            state.connects.push([type, device.id]);
            if (state.connectError) throw state.connectError;
            const connection = {
                device: {connection: type, id: device.id, name: device.name, details: []},
                ensureReady: async () => {
                    if (state.readyError) throw state.readyError;
                },
                send: async (document) => {
                    state.sent.push(document);
                },
                watch: (onLost) => {
                    state.lost.push(onLost);
                    return () => {
                    };
                },
            };
            state.active = connection;
            return connection;
        },
        disconnect: async () => {
            state.active = null;
        },
        getActiveConnection: () => state.active,
    });
}

const batchPrint = load(compile(await readFile(new URL('../../lib/printer/batch-print.ts', import.meta.url), 'utf8')), {});
const {PrinterContext, PrinterProvider} = load(
    compile(await readFile(new URL('./printer-provider.tsx', import.meta.url), 'utf8')),
    {
        react: React,
        'react/jsx-runtime': require('react/jsx-runtime'),
        '@/lib/printer/printer-service': {
            get printerService() {
                return service;
            }
        },
        '@/lib/printer/transports/webusb': {isWebUsbSupported: () => webUsbSupported},
        '@/lib/printer/batch-print': batchPrint,
        '@/lib/printer/label-templates': {
            buildFeedDocument: () => 'feed',
            buildLabelDocument: async (item) => `label:${item}`,
            selectSupportedLabelSize: () => 'small_50x20',
        },
        '@/hooks/use-local-configuration': {
            getLabelSize: () => 'small_50x20',
            getSavedPrinter: () => savedPrinter,
            setSavedPrinter: (value) => {
                savedPrinter = value;
            },
        },
    },
);

const template = {supportedSizes: ['small_50x20']};
const BROWSER_PRINT_PRINTER = {connection: 'browserprint', id: 'bp-1', name: 'ZD420 (Browser Print)'};

let printer;

function Probe() {
    printer = React.useContext(PrinterContext);
    return null;
}

async function renderProvider() {
    await act(async () => {
        render(React.createElement(PrinterProvider, null, React.createElement(Probe)));
    });
}

test.beforeEach(() => {
    webUsbSupported = true;
    savedPrinter = null;
    service = createService();
});

test.afterEach(() => cleanup());

test('does not contact Browser Print on load unless a Browser Print printer was saved', async () => {
    await renderProvider();
    assert.equal(service.browserPrintProbes, 0);
    assert.deepEqual(printer.availability, {webusb: 'available', browserprint: 'unknown'});
    assert.equal(printer.isConnected, false);
    assert.equal(printer.isSupported, true);
});

test('reconnects to the saved Browser Print printer', async () => {
    savedPrinter = BROWSER_PRINT_PRINTER;
    await renderProvider();
    await waitFor(() => assert.equal(printer.isConnected, true));
    assert.equal(service.browserPrintProbes, 1);
    assert.deepEqual(service.connects, [['browserprint', 'bp-1']]);
    assert.equal(printer.device.name, 'ZD420 (Browser Print)');
    assert.equal(printer.availability.browserprint, 'available');
});

test('leaves a saved Browser Print printer alone when Browser Print is not running', async () => {
    savedPrinter = BROWSER_PRINT_PRINTER;
    service.browserPrintAvailable = false;
    await renderProvider();
    await waitFor(() => assert.equal(printer.availability.browserprint, 'unavailable'));
    assert.deepEqual(service.connects, []);
    assert.deepEqual(savedPrinter, BROWSER_PRINT_PRINTER, 'kept for when Browser Print is running again');
});

test('falls back to a paired USB printer and remembers it', async () => {
    service.paired = [{connection: 'webusb', id: 'usb-1', name: 'ZD420', details: []}];
    await renderProvider();
    await waitFor(() => assert.equal(printer.isConnected, true));
    assert.deepEqual(savedPrinter, {connection: 'webusb', id: 'usb-1', name: 'ZD420'});
});

test('is unsupported once every connection type is known to be unavailable', async () => {
    webUsbSupported = false;
    service.browserPrintAvailable = false;
    await renderProvider();
    assert.equal(printer.isSupported, true, 'Browser Print has not been checked yet');
    await act(() => printer.checkAvailability());
    assert.equal(printer.isSupported, false);
});

test('re-checks Browser Print only when forced', async () => {
    await renderProvider();
    await act(() => printer.checkAvailability());
    await act(() => printer.checkAvailability());
    assert.equal(service.browserPrintProbes, 1);
    await act(() => printer.checkAvailability({force: true}));
    assert.equal(service.browserPrintProbes, 2);
});

test('connects to a chosen printer, or reports why it could not', async () => {
    await renderProvider();

    let ok;
    await act(async () => {
        ok = await printer.connect('browserprint', BROWSER_PRINT_PRINTER);
    });
    assert.equal(ok, true);
    assert.equal(printer.device.id, 'bp-1');

    service.connectError = new Error('ZD420 is offline.');
    await act(async () => {
        ok = await printer.connect('browserprint', BROWSER_PRINT_PRINTER);
    });
    assert.equal(ok, false);
    assert.equal(printer.isConnected, false);
    assert.equal(printer.error, 'ZD420 is offline.');
});

test('closing the USB device picker is not an error', async () => {
    await renderProvider();
    let ok;
    await act(async () => {
        ok = await printer.connect('webusb');
    });
    assert.equal(ok, false);
    assert.equal(printer.error, null);
    assert.equal(printer.isConnecting, false);
});

test('checks the printer is ready before printing', async () => {
    savedPrinter = BROWSER_PRINT_PRINTER;
    await renderProvider();
    await waitFor(() => assert.equal(printer.isConnected, true));

    let ok;
    await act(async () => {
        ok = await printer.printLabel('item-1', template, {copies: 2});
    });
    assert.equal(ok, true);
    assert.deepEqual(service.sent, ['label:item-1']);

    service.readyError = new Error('ZD420 is not ready: Paper Out.');
    await act(async () => {
        ok = await printer.printLabel('item-2', template);
    });
    assert.equal(ok, false);
    assert.equal(printer.error, 'ZD420 is not ready: Paper Out.');
    assert.deepEqual(service.sent, ['label:item-1'], 'nothing is sent to a printer that is not ready');
    assert.equal(printer.isPrinting, false);
});

test('checks readiness once for a batch and fails the whole batch if not ready', async () => {
    savedPrinter = BROWSER_PRINT_PRINTER;
    await renderProvider();
    await waitFor(() => assert.equal(printer.isConnected, true));

    let result;
    await act(async () => {
        result = await printer.printBatchLabels(['a', 'b', 'c'], template);
    });
    assert.deepEqual(result, {success: 3, failed: 0});

    service.readyError = new Error('ZD420 is not ready: Head Open.');
    await act(async () => {
        result = await printer.printBatchLabels(['d', 'e'], template);
    });
    assert.deepEqual(result, {success: 0, failed: 2});
    assert.equal(printer.error, 'ZD420 is not ready: Head Open.');
});

test('marks the printer disconnected when it is lost, keeping it for the next visit', async () => {
    savedPrinter = BROWSER_PRINT_PRINTER;
    await renderProvider();
    await waitFor(() => assert.equal(printer.isConnected, true));

    await act(async () => service.lost.at(-1)());
    assert.equal(printer.isConnected, false);
    assert.equal(printer.error, 'ZD420 (Browser Print) is no longer reachable.');
    assert.equal(service.active, null);
    assert.deepEqual(savedPrinter, BROWSER_PRINT_PRINTER);
});

test('disconnecting forgets the printer so it is not reconnected next visit', async () => {
    savedPrinter = BROWSER_PRINT_PRINTER;
    await renderProvider();
    await waitFor(() => assert.equal(printer.isConnected, true));

    await act(() => printer.disconnect());
    assert.equal(printer.isConnected, false);
    assert.equal(savedPrinter, null);
});

test('feeds a label after checking the printer is ready', async () => {
    savedPrinter = BROWSER_PRINT_PRINTER;
    await renderProvider();
    await waitFor(() => assert.equal(printer.isConnected, true));

    let ok;
    await act(async () => {
        ok = await printer.feedLabel();
    });
    assert.equal(ok, true);
    assert.deepEqual(service.sent, ['feed']);
});
