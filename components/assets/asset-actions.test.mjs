import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const source = await readFile(new URL('./asset-actions.tsx', import.meta.url), 'utf8');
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
let clipboardWrites;
let clipboardHandler;
Object.defineProperty(globalThis, 'navigator', {
    value: {
        ...dom.window.navigator,
        userAgent: dom.window.navigator.userAgent,
        clipboard: {
            writeText: async (text) => {
                clipboardWrites.push(text);
                return clipboardHandler(text);
            },
        },
    },
    configurable: true,
});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const asset = {
    id: '7',
    name: 'Charger',
    type: 'accessory',
    serial: 'SN-7',
    description: null,
    lifecycle: null,
    is_museum_article: false,
    product: null,
    reference_photo: null,
    location: {id: '10', name: 'Shelf A', slug: null, type: null},
};
const assetLabelTemplate = {displayName: (item) => item.name};
let toastCalls;
let printCalls;
let printHandler;
let isConnected;
let locationDialogProps;
let previewDialogProps;

const componentModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@/components/ui/button') {
            return {
                Button: ({children, variant, ...props}) => React.createElement('button', {
                    ...props,
                    'data-variant': variant,
                }, children),
            };
        }
        if (specifier === '@/components/ui/toast') {
            return {toast: {add: (toast) => toastCalls.push(toast)}};
        }
        if (specifier === '@/components/printer/label-preview-dialog') {
            return {
                LabelPreviewDialog: (props) => {
                    previewDialogProps = props;
                    return props.open ? React.createElement('section', {role: 'dialog'}, 'Label preview') : null;
                },
            };
        }
        if (specifier === '@/components/assets/change-asset-location-dialog') {
            return {
                ChangeAssetLocationDialog: (props) => {
                    locationDialogProps = props;
                    return props.open ? React.createElement('section', {role: 'dialog'}, 'Change location') : null;
                },
            };
        }
        if (specifier === '@/hooks/use-printer') {
            return {
                usePrinter: () => ({
                    isConnected,
                    printLabel: async (...args) => {
                        printCalls.push(args);
                        return printHandler(...args);
                    },
                }),
            };
        }
        if (specifier === '@/lib/printer/label-templates') return {assetLabelTemplate};
        if (specifier === '@/lib/location-slug') return {asset_slug: 'i.mpm.ax/a/'};
        if (specifier === '@/lib/clipboard') return require('../../lib/clipboard.ts');
        if (specifier === '@/lib/printer/quick-print') return require('../../lib/printer/quick-print.ts');
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
        if (specifier === '@hugeicons/core-free-icons') return {};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);

const {AssetActions} = componentModule.exports;

async function clickAndFlush(name) {
    await act(async () => {
        fireEvent.click(screen.getByRole('button', {name}));
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

// Print jobs show progress first; these are the outcomes that replace it.
const printOutcomes = (toasts) => toasts
    .filter((toast) => toast.type !== 'loading')
    .map(({type, description}) => ({type, description}));

describe('AssetActions', {concurrency: false}, () => {
    beforeEach(() => {
        clipboardWrites = [];
        clipboardHandler = async () => undefined;
        toastCalls = [];
        printCalls = [];
        printHandler = async () => true;
        isConnected = true;
        locationDialogProps = undefined;
        previewDialogProps = undefined;
    });

    afterEach(() => cleanup());

    it('copies the asset URI', async () => {
        render(React.createElement(AssetActions, {asset}));
        await clickAndFlush('Copy URI');
        assert.deepEqual(clipboardWrites, ['i.mpm.ax/a/7']);
        assert.deepEqual(toastCalls, [{type: 'success', description: 'Copied i.mpm.ax/a/7'}]);
    });

    it('reports a clipboard failure', async () => {
        clipboardHandler = async () => {
            throw new Error('denied');
        };
        render(React.createElement(AssetActions, {asset}));
        await clickAndFlush('Copy URI');
        assert.deepEqual(toastCalls, [{type: 'error', description: 'Unable to copy to the clipboard.'}]);
    });

    it('quick prints two labels when the printer is connected', async () => {
        render(React.createElement(AssetActions, {asset}));
        await clickAndFlush('Quick Tag (print 2 labels)');
        assert.deepEqual(printCalls, [[asset, assetLabelTemplate, {copies: 2}]]);
        assert.deepEqual(printOutcomes(toastCalls), [{type: 'success', description: 'Printed labels for Charger'}]);
    });

    it('does not print when the printer is disconnected', async () => {
        isConnected = false;
        render(React.createElement(AssetActions, {asset}));
        await clickAndFlush('Quick Tag (print 2 labels)');
        assert.equal(printCalls.length, 0);
        assert.match(toastCalls[0].description, /Printer is not connected/);
    });

    it('reports failed print jobs', async () => {
        printHandler = async () => false;
        render(React.createElement(AssetActions, {asset}));
        await clickAndFlush('Quick Tag (print 2 labels)');
        assert.deepEqual(printOutcomes(toastCalls), [{type: 'error', description: 'Print job failed.'}]);
    });

    it('opens the label preview for the asset', async () => {
        render(React.createElement(AssetActions, {asset}));
        assert.equal(screen.queryByText('Label preview'), null);
        await clickAndFlush('Preview & Print...');
        assert.ok(screen.getByText('Label preview'));
        assert.equal(previewDialogProps.item, asset);
        assert.equal(previewDialogProps.template, assetLabelTemplate);
    });

    it('opens the change location dialog and forwards location changes', async () => {
        const changes = [];
        render(React.createElement(AssetActions, {asset, onLocationChanged: (location) => changes.push(location)}));
        await clickAndFlush('Change Location');
        assert.ok(screen.getByText('Change location'));
        assert.equal(locationDialogProps.assetId, '7');
        assert.deepEqual(locationDialogProps.currentLocation, asset.location);
        locationDialogProps.onLocationChanged({id: '20', name: 'Shelf B'});
        assert.deepEqual(changes, [{id: '20', name: 'Shelf B'}]);
    });
});
