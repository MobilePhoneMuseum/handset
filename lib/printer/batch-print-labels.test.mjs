import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {batchPrintLabels} from './batch-print-labels.ts';

const template = {name: 'template'};

function setup(isConnected, printBatchLabels) {
    const notifications = [];
    const calls = [];
    const printer = {
        isConnected,
        printBatchLabels: async (...args) => {
            calls.push(args);
            return printBatchLabels();
        },
    };
    return {printer, calls, notifications, notify: (notification) => notifications.push(notification)};
}

describe('batchPrintLabels', () => {
    it('prints a label per item and reports partial failures', async () => {
        const {printer, calls, notifications, notify} = setup(true, () => ({success: 2, failed: 1}));
        assert.equal(await batchPrintLabels(printer, ['a', 'b', 'c'], template, notify), true);
        assert.deepEqual(calls, [[['a', 'b', 'c'], template]]);
        assert.deepEqual(notifications, [{type: 'success', description: 'Printed 2 labels (1 failed)'}]);
    });

    it('does not print without a connected printer', async () => {
        const {printer, calls, notifications, notify} = setup(false, () => ({success: 1, failed: 0}));
        assert.equal(await batchPrintLabels(printer, ['a'], template, notify), false);
        assert.equal(calls.length, 0);
        assert.match(notifications[0].description, /Printer is not connected/);
    });

    it('keeps the selection when nothing printed or the job threw', async () => {
        let result = setup(true, () => ({success: 0, failed: 1}));
        assert.equal(await batchPrintLabels(result.printer, ['a'], template, result.notify), false);
        assert.equal(result.notifications[0].description, 'Batch printing failed. Please check printer connection.');

        result = setup(true, () => {
            throw new Error('USB disconnected');
        });
        assert.equal(await batchPrintLabels(result.printer, ['a'], template, result.notify), false);
        assert.equal(result.notifications[0].description, 'An error occurred during batch printing.');
    });
});
