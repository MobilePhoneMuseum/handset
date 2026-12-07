import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import typescript from 'typescript';

const usbDevice = {
    vendorId: 0x0a5f,
    productId: 0x0120,
    serialNumber: 'D0J200600437',
    productName: 'ZTC ZD420-203dpi ZPL',
    manufacturerName: 'Zebra Technologies',
};

const usb = new EventTarget();
usb.paired = [usbDevice];
usb.requestResult = usbDevice;
usb.getDevices = async () => usb.paired;
usb.requestDevice = async () => {
    if (usb.requestResult instanceof Error) throw usb.requestResult;
    return usb.requestResult;
};
globalThis.window = {};
Object.defineProperty(globalThis, 'navigator', {value: {usb}, configurable: true});

const printerCalls = [];
let sendResult = true;
const LabelPrinter = {
    fromUSBDevice: async (device) => ({
        sendDocument: async (document) => {
            printerCalls.push(['send', device, document]);
            return sendResult;
        },
        dispose: async () => printerCalls.push(['dispose', device]),
    }),
};

const source = await readFile(new URL('./webusb.ts', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022},
}).outputText;
const transportModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'webzlp') return {LabelPrinter};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    transportModule,
    transportModule.exports,
);
const {getUsbDeviceId, webUsbTransport} = transportModule.exports;

const ID = '0x0a5f:0x0120:D0J200600437';

test.beforeEach(() => {
    usb.paired = [usbDevice];
    usb.requestResult = usbDevice;
    printerCalls.length = 0;
    sendResult = true;
});

test('identifies USB printers by vendor, product and serial number', () => {
    assert.equal(getUsbDeviceId(usbDevice), ID);
    assert.equal(getUsbDeviceId({...usbDevice, serialNumber: undefined}), '0x0a5f:0x0120:');
});

test('lists paired printers with their USB details', async () => {
    assert.deepEqual(await webUsbTransport.listDevices(), [{
        connection: 'webusb',
        id: ID,
        name: 'ZTC ZD420-203dpi ZPL',
        details: [
            {label: 'Manufacturer', value: 'Zebra Technologies'},
            {label: 'Serial Number', value: 'D0J200600437'},
            {label: 'USB Vendor ID', value: '0x0a5f'},
            {label: 'USB Product ID', value: '0x0120'},
        ],
    }]);
});

test('treats closing the device picker as no choice rather than an error', async () => {
    usb.requestResult = new DOMException('No device selected.', 'NotFoundError');
    assert.equal(await webUsbTransport.requestDevice(), null);

    usb.requestResult = new DOMException('Access denied.', 'SecurityError');
    await assert.rejects(webUsbTransport.requestDevice(), /Access denied/);
});

test('connects only to the paired printer with the same id', async () => {
    const connection = await webUsbTransport.connect({id: ID, name: 'Anything'});
    assert.equal(connection.device.id, ID);

    usb.paired = [{...usbDevice, serialNumber: 'OTHER'}];
    await assert.rejects(webUsbTransport.connect({id: ID, name: 'Front desk'}), /Front desk is not plugged in/);
});

test('turns a failed WebZLP send into an error', async () => {
    const connection = await webUsbTransport.connect({id: ID, name: 'ZD420'});
    await connection.send({commands: []});
    sendResult = false;
    await assert.rejects(connection.send({commands: []}), /Print job failed/);
    await connection.dispose();
    assert.deepEqual(printerCalls.map(([call]) => call), ['send', 'send', 'dispose']);
});

test('reports the printer lost only when that printer is unplugged', async () => {
    const connection = await webUsbTransport.connect({id: ID, name: 'ZD420'});
    let lost = 0;
    const stop = connection.watch(() => lost++);

    const unplug = (device) => usb.dispatchEvent(Object.assign(new Event('disconnect'), {device}));
    unplug({...usbDevice});
    assert.equal(lost, 0);
    unplug(usbDevice);
    assert.equal(lost, 1);

    stop();
    unplug(usbDevice);
    assert.equal(lost, 1);
});
