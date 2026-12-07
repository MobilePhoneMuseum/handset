import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import typescript from 'typescript';

const source = await readFile(new URL('./printer-service.ts', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022},
}).outputText;
const serviceModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === '@/lib/printer/transports/webusb') return {webUsbTransport: {}};
        if (specifier === '@/lib/printer/transports/browser-print') return {browserPrintTransport: {}};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    serviceModule,
    serviceModule.exports,
);
const {PrinterService} = serviceModule.exports;

function fakeTransport(type, log) {
    return {
        type,
        connect: async (device) => {
            log.push(`connect ${type} ${device.id}`);
            return {
                device: {connection: type, ...device, details: []},
                dispose: async () => log.push(`dispose ${type} ${device.id}`),
            };
        },
    };
}

test('closes the previous connection before opening another', async () => {
    const log = [];
    const service = new PrinterService({
        webusb: fakeTransport('webusb', log),
        browserprint: fakeTransport('browserprint', log),
    });

    const first = await service.connect('webusb', {id: 'usb-1', name: 'USB'});
    assert.equal(service.getActiveConnection(), first);
    const second = await service.connect('browserprint', {id: 'bp-1', name: 'BP'});
    assert.equal(service.getActiveConnection(), second);
    await service.disconnect();
    assert.equal(service.getActiveConnection(), null);

    assert.deepEqual(log, [
        'connect webusb usb-1',
        'dispose webusb usb-1',
        'connect browserprint bp-1',
        'dispose browserprint bp-1',
    ]);
});

test('only asks for a device on transports with a picker', async () => {
    const service = new PrinterService({
        webusb: {requestDevice: async () => ({id: 'picked'})},
        browserprint: {},
    });
    assert.deepEqual(await service.requestDevice('webusb'), {id: 'picked'});
    assert.equal(await service.requestDevice('browserprint'), null);
});
