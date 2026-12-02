import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {quickPrintLabel} from './quick-print.ts';

const template = {displayName: (item) => item.name};
const item = {name: 'Nokia 3310'};

function setup({isConnected = true, result = true} = {}) {
    const notifications = [];
    const printCalls = [];
    const printer = {
        isConnected,
        printLabel: async (...args) => {
            printCalls.push(args);
            if (result instanceof Error) throw result;
            return result;
        },
    };
    return {notifications, printCalls, printer, notify: (notification) => notifications.push(notification)};
}

describe('quickPrintLabel', () => {
    it('prints small labels and reports success, pluralising by copies', async () => {
        const {notifications, printCalls, printer, notify} = setup();
        assert.equal(await quickPrintLabel(printer, item, template, 2, notify), true);
        assert.equal(await quickPrintLabel(printer, item, template, 1, notify), true);
        assert.deepEqual(printCalls, [
            [item, template, {labelSize: 'small_50x20', copies: 2}],
            [item, template, {labelSize: 'small_50x20', copies: 1}],
        ]);
        assert.deepEqual(notifications, [
            {type: 'success', description: 'Printed labels for Nokia 3310'},
            {type: 'success', description: 'Printed label for Nokia 3310'},
        ]);
    });

    it('does not print when the printer is disconnected', async () => {
        const {notifications, printCalls, printer, notify} = setup({isConnected: false});
        assert.equal(await quickPrintLabel(printer, item, template, 2, notify), false);
        assert.equal(printCalls.length, 0);
        assert.match(notifications[0].description, /Printer is not connected/);
    });

    it('reports failed and throwing print jobs', async () => {
        const failed = setup({result: false});
        assert.equal(await quickPrintLabel(failed.printer, item, template, 1, failed.notify), false);
        assert.deepEqual(failed.notifications, [{type: 'error', description: 'Print job failed.'}]);

        const thrown = setup({result: new Error('USB gone')});
        assert.equal(await quickPrintLabel(thrown.printer, item, template, 1, thrown.notify), false);
        assert.deepEqual(thrown.notifications, [{type: 'error', description: 'An error occurred while printing.'}]);
    });
});
