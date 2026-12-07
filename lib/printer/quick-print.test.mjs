import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
    batchPrintLabels,
    OPEN_PRINTER_SETTINGS_EVENT,
    printerNotConnected,
    quickPrintLabel,
    startPrintJob,
} from './quick-print.ts';

const template = {displayName: (item) => item.name};
const item = {name: 'Nokia 3310'};

function setup({isConnected = true, result = true, batchResult = {success: 1, failed: 0}} = {}) {
    const notifications = [];
    const printCalls = [];
    const printer = {
        isConnected,
        printLabel: async (...args) => {
            printCalls.push(args);
            if (result instanceof Error) throw result;
            return result;
        },
        printBatchLabels: async (...args) => {
            printCalls.push(args);
            if (batchResult instanceof Error) throw batchResult;
            return batchResult;
        },
    };
    return {notifications, printCalls, printer, notify: (notification) => notifications.push(notification)};
}

// Each job shows progress, then its outcome replaces it (same id) and hides as usual (timeout reset).
function outcomes(notifications) {
    const results = [];
    for (let index = 0; index < notifications.length; index += 2) {
        const [progress, outcome] = [notifications[index], notifications[index + 1]];
        assert.equal(progress.type, 'loading');
        assert.equal(progress.timeout, 0);
        assert.equal(outcome.id, progress.id);
        assert.ok('timeout' in outcome && outcome.timeout === undefined);
        results.push({progress: progress.description, type: outcome.type, description: outcome.description});
    }
    return results;
}

describe('startPrintJob', () => {
    it('gives each job its own id', () => {
        const notifications = [];
        const notify = (notification) => notifications.push(notification);
        startPrintJob(notify, 'one');
        startPrintJob(notify, 'two');
        assert.notEqual(notifications[0].id, notifications[1].id);
    });
});

describe('printerNotConnected', () => {
    it('offers a button that opens printer settings', () => {
        const opened = [];
        globalThis.window = new EventTarget();
        window.addEventListener(OPEN_PRINTER_SETTINGS_EVENT, () => opened.push(true));
        const notification = printerNotConnected();
        assert.equal(notification.type, 'error');
        assert.equal(notification.actionProps.children, 'Printer Settings');
        notification.actionProps.onClick();
        assert.equal(opened.length, 1);
        delete globalThis.window;
    });
});

describe('quickPrintLabel', () => {
    it('shows progress, then reports success, pluralising by copies', async () => {
        const {notifications, printCalls, printer, notify} = setup();
        assert.equal(await quickPrintLabel(printer, item, template, 2, notify), true);
        assert.equal(await quickPrintLabel(printer, item, template, 1, notify), true);
        assert.deepEqual(printCalls, [
            [item, template, {copies: 2}],
            [item, template, {copies: 1}],
        ]);
        assert.deepEqual(outcomes(notifications), [
            {
                progress: 'Printing labels for Nokia 3310...',
                type: 'success',
                description: 'Printed labels for Nokia 3310'
            },
            {
                progress: 'Printing label for Nokia 3310...',
                type: 'success',
                description: 'Printed label for Nokia 3310'
            },
        ]);
    });

    it('does not print when the printer is disconnected', async () => {
        const {notifications, printCalls, printer, notify} = setup({isConnected: false});
        assert.equal(await quickPrintLabel(printer, item, template, 2, notify), false);
        assert.equal(printCalls.length, 0);
        assert.equal(notifications.length, 1);
        assert.equal(notifications[0].description, printerNotConnected().description);
        assert.equal(notifications[0].actionProps.children, 'Printer Settings');
    });

    it('reports failed and throwing print jobs', async () => {
        const failed = setup({result: false});
        assert.equal(await quickPrintLabel(failed.printer, item, template, 1, failed.notify), false);
        assert.deepEqual(outcomes(failed.notifications).map(({type, description}) => ({type, description})),
            [{type: 'error', description: 'Print job failed.'}]);

        const thrown = setup({result: new Error('USB gone')});
        assert.equal(await quickPrintLabel(thrown.printer, item, template, 1, thrown.notify), false);
        assert.deepEqual(outcomes(thrown.notifications).map(({type, description}) => ({type, description})),
            [{type: 'error', description: 'An error occurred while printing.'}]);
    });
});

describe('batchPrintLabels', () => {
    it('prints a label per item, warning about partial failures', async () => {
        const {printer, printCalls, notifications, notify} = setup({batchResult: {success: 2, failed: 1}});
        assert.equal(await batchPrintLabels(printer, ['a', 'b', 'c'], template, notify), true);
        assert.deepEqual(printCalls, [[['a', 'b', 'c'], template]]);
        assert.deepEqual(outcomes(notifications), [
            {progress: 'Printing 3 labels...', type: 'warning', description: 'Printed 2 labels (1 failed).'},
        ]);
    });

    it('reports a full batch as a success', async () => {
        const {printer, notifications, notify} = setup({batchResult: {success: 1, failed: 0}});
        assert.equal(await batchPrintLabels(printer, ['a'], template, notify), true);
        assert.deepEqual(outcomes(notifications), [
            {progress: 'Printing 1 label...', type: 'success', description: 'Printed 1 label.'},
        ]);
    });

    it('does not print without a connected printer', async () => {
        const {printer, printCalls, notifications, notify} = setup({isConnected: false});
        assert.equal(await batchPrintLabels(printer, ['a'], template, notify), false);
        assert.equal(printCalls.length, 0);
        assert.match(notifications[0].description, /Printer is not connected/);
    });

    it('keeps the selection when nothing printed or the job threw', async () => {
        let result = setup({batchResult: {success: 0, failed: 1}});
        assert.equal(await batchPrintLabels(result.printer, ['a'], template, result.notify), false);
        assert.equal(outcomes(result.notifications)[0].description, 'Batch printing failed. Please check printer connection.');

        result = setup({batchResult: new Error('USB disconnected')});
        assert.equal(await batchPrintLabels(result.printer, ['a'], template, result.notify), false);
        assert.equal(outcomes(result.notifications)[0].description, 'An error occurred during batch printing.');
    });
});
