import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import test from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const source = await readFile(new URL('./label-preview-dialog.tsx', import.meta.url), 'utf8');
const compiled = typescript.transpileModule(source, {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, fireEvent, render, screen, waitFor} = await import('@testing-library/react');
let renderRequests = [];
let printerCalls = [];
let openChanges = [];
let configuredLabelSize = 'small_50x20';
const printer = {
    isConnected: true,
    isPrinting: false,
    isSupported: true,
    printLabel: async (...args) => {
        printerCalls.push(args);
        return true;
    },
};
const componentModule = {exports: {}};

new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@/lib/printer/quick-print') return require('../../lib/printer/quick-print.ts');
        if (specifier === '@/hooks/use-printer') return {usePrinter: () => printer};
        if (specifier === '@/hooks/use-local-configuration') return {useCurrentLabelSize: () => configuredLabelSize};
        if (specifier === '@/lib/printer/types') return {};
        if (specifier === '@/lib/printer/label-templates') {
            return {
                generateLabelSvg: (...args) => new Promise((resolve, reject) => renderRequests.push({
                    args,
                    resolve,
                    reject
                })),
                LABEL_SIZE_LABELS: {small_50x20: 'Small', small_50x25: 'Medium', medium_70x30: 'Large'},
                selectSupportedLabelSize: (template, ...preferredSizes) =>
                    preferredSizes.find((size) => size && template.supportedSizes.includes(size))
                    ?? template.supportedSizes[0],
            };
        }
        if (specifier === '@/components/ui/dialog') {
            const Container = ({children}) => React.createElement('div', null, children);
            return {
                Dialog: Container,
                DialogContent: Container,
                DialogDescription: Container,
                DialogFooter: Container,
                DialogHeader: Container,
                DialogTitle: Container,
            };
        }
        if (specifier === '@/components/ui/button') {
            return {
                Button: ({children, disabled, onClick, className}) => React.createElement('button', {
                    disabled,
                    onClick,
                    className
                }, children)
            };
        }
        if (specifier === '@/components/ui/alert') {
            const Container = ({children}) => React.createElement('div', null, children);
            return {
                Alert: ({children}) => React.createElement('div', {role: 'alert'}, children),
                AlertDescription: Container,
                AlertTitle: Container,
            };
        }
        if (specifier === '@/components/ui/input') return {Input: (props) => React.createElement('input', props)};
        if (specifier === '@/components/ui/label') return {
            Label: ({
                        children,
                        ...props
                    }) => React.createElement('label', props, children)
        };
        if (specifier === '@/components/ui/toast') return {
            toast: {
                add() {
                }
            }
        };
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
        if (specifier === '@hugeicons/core-free-icons') {
            return {Alert02Icon: {}, Loading03Icon: {}, PrinterIcon: {}, UsbIcon: {}};
        }
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);

const {LabelPreviewDialog} = componentModule.exports;
const template = {
    supportedSizes: ['small_50x20', 'small_50x25'],
    displayName: (item) => item.id,
    getContent: (item) => item,
    render: () => '',
};

function renderDialog(item, open = true) {
    return render(React.createElement(LabelPreviewDialog, {
        item,
        template,
        open,
        onOpenChange: (value) => openChanges.push(value),
    }));
}

function deferredSvg(svg) {
    const request = renderRequests.at(-1);
    request.resolve(svg);
    return request;
}

test('preview loading, failures, print gating, and stale async results are handled', {timeout: 15000}, async () => {
    renderRequests = [];
    printerCalls = [];
    openChanges = [];
    const firstItem = {id: 'first'};
    const currentItem = {id: 'current'};
    const view = renderDialog(firstItem);

    await waitFor(() => assert.equal(renderRequests.length, 1));
    assert.ok(screen.getByRole('status'));
    assert.equal(screen.getByRole('button', {name: /Print/}).disabled, true);

    view.rerender(React.createElement(LabelPreviewDialog, {
        item: currentItem,
        template,
        open: true,
        onOpenChange: (value) => openChanges.push(value),
    }));
    await waitFor(() => assert.equal(renderRequests.length, 2));
    await act(async () => {
        renderRequests[0].resolve('<svg id="stale-item" />');
        await Promise.resolve();
    });
    assert.ok(screen.getByRole('status'));
    assert.equal(document.querySelector('#stale-item'), null);

    fireEvent.change(screen.getByLabelText('Label Size'), {target: {value: 'small_50x25'}});
    await waitFor(() => assert.equal(renderRequests.length, 3));
    await act(async () => {
        renderRequests[1].resolve('<svg id="stale-size" />');
        await Promise.resolve();
    });
    assert.ok(screen.getByRole('status'));
    assert.equal(document.querySelector('#stale-size'), null);

    view.rerender(React.createElement(LabelPreviewDialog, {
        item: currentItem,
        template,
        open: false,
        onOpenChange: (value) => openChanges.push(value),
    }));
    view.rerender(React.createElement(LabelPreviewDialog, {
        item: currentItem,
        template,
        open: true,
        onOpenChange: (value) => openChanges.push(value),
    }));
    await waitFor(() => assert.equal(renderRequests.length, 4));
    assert.equal(screen.getByLabelText('Label Size').value, 'small_50x20');
    assert.equal(renderRequests[3].args[2].labelSize, 'small_50x20');
    await act(async () => {
        renderRequests[2].resolve('<svg id="stale-closed" />');
        await Promise.resolve();
    });
    assert.ok(screen.getByRole('status'));
    assert.equal(document.querySelector('#stale-closed'), null);

    await act(async () => {
        deferredSvg('<svg id="current-preview"><text>ready</text></svg>');
        await Promise.resolve();
    });
    assert.ok(document.querySelector('#current-preview'));
    const printButton = screen.getByRole('button', {name: /Print/});
    assert.equal(printButton.disabled, false);
    await act(async () => {
        fireEvent.click(printButton);
        await Promise.resolve();
    });
    assert.equal(printerCalls.length, 1);
    assert.equal(printerCalls[0][0], currentItem);
    assert.equal(printerCalls[0][2].labelSize, 'small_50x20');
    assert.deepEqual(openChanges, [false]);

    cleanup();
    renderRequests = [];
    const failedView = renderDialog({id: 'failed'});
    await waitFor(() => assert.equal(renderRequests.length, 1));
    await act(async () => {
        renderRequests[0].reject(new Error('Failed to load label font.'));
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
    assert.match(screen.getByRole('alert').textContent, /Failed to load label font/);
    assert.equal(screen.getByRole('button', {name: /Print/}).disabled, true);
    failedView.unmount();
    cleanup();
});

test('defaults to the configured label size and prints with a per-task override', {timeout: 15000}, async () => {
    renderRequests = [];
    printerCalls = [];
    openChanges = [];
    configuredLabelSize = 'small_50x25';
    const item = {id: 'configured'};
    const view = renderDialog(item);

    await waitFor(() => assert.equal(renderRequests.length, 1));
    assert.equal(screen.getByLabelText('Label Size').value, 'small_50x25');
    assert.equal(renderRequests[0].args[2].labelSize, 'small_50x25');
    assert.equal(screen.queryByRole('alert'), null);

    fireEvent.change(screen.getByLabelText('Label Size'), {target: {value: 'small_50x20'}});
    assert.match(
        screen.getByRole('alert').textContent,
        /Label Size Override.*The printer is configured for Medium labels - ensure Small labels are loaded before printing\./,
    );
    await waitFor(() => assert.equal(renderRequests.length, 2));
    await act(async () => {
        deferredSvg('<svg id="override-preview" />');
        await Promise.resolve();
    });
    await act(async () => {
        fireEvent.click(screen.getByRole('button', {name: /Print/}));
        await Promise.resolve();
    });
    assert.equal(printerCalls.length, 1);
    assert.equal(printerCalls[0][2].labelSize, 'small_50x20');

    // A configured size the template can't print falls back to the template's default size
    configuredLabelSize = 'medium_70x30';
    view.rerender(React.createElement(LabelPreviewDialog, {
        item, template, open: false, onOpenChange: () => {
        }
    }));
    view.rerender(React.createElement(LabelPreviewDialog, {
        item, template, open: true, onOpenChange: () => {
        }
    }));
    assert.equal(screen.getByLabelText('Label Size').value, 'small_50x20');
    assert.match(screen.getByRole('alert').textContent, /configured for Large labels - ensure Small labels are loaded/);

    view.unmount();
    cleanup();
    configuredLabelSize = 'small_50x20';
    dom.window.close();
});