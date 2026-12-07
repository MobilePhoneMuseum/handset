import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const source = await readFile(new URL('./location-actions.tsx', import.meta.url), 'utf8');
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
const location = {id: '20', name: 'Shelf B', slug: 'shelf-b', type: 'shelf', location: {id: '30', name: 'Room 1'}};
const locationLabelTemplate = {displayName: (item) => item.name};
let toastCalls;
let printCalls;
let printHandler;
let isConnected;
let parentDialogProps;
let previewDialogProps;
let routerPushes;

const componentModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === 'next/navigation') return {useRouter: () => ({push: (href) => routerPushes.push(href)})};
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
        if (specifier === '@/components/locations/change-location-parent-dialog') {
            return {
                ChangeLocationParentDialog: (props) => {
                    parentDialogProps = props;
                    return props.open ? React.createElement('section', {role: 'dialog'}, 'Set parent') : null;
                },
            };
        }
        if (specifier === '@/components/locations/location-summary-card') {
            return {getLocationTitle: (item) => item.name?.trim() || `Unnamed location (${item.id})`};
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
        if (specifier === '@/lib/printer/label-templates') return {locationLabelTemplate};
        if (specifier === '@/lib/location-slug') return {location_slug: 'i.mpm.ax/loc/'};
        if (specifier === '@/lib/clipboard') return require('../../lib/clipboard.ts');
        if (specifier === '@/lib/printer/quick-print') return require('../../lib/printer/quick-print.ts');
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
        if (specifier === '@hugeicons/core-free-icons') return {};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);

const {LocationActions} = componentModule.exports;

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

describe('LocationActions', {concurrency: false}, () => {
    beforeEach(() => {
        clipboardWrites = [];
        clipboardHandler = async () => undefined;
        toastCalls = [];
        printCalls = [];
        printHandler = async () => true;
        isConnected = true;
        parentDialogProps = undefined;
        previewDialogProps = undefined;
        routerPushes = [];
    });

    afterEach(() => cleanup());

    it('copies the location URI', async () => {
        render(React.createElement(LocationActions, {location}));
        await clickAndFlush('Copy URI');
        assert.deepEqual(clipboardWrites, ['i.mpm.ax/loc/20']);
        assert.deepEqual(toastCalls, [{type: 'success', description: 'Copied i.mpm.ax/loc/20'}]);
    });

    it('quick prints one label when the printer is connected', async () => {
        render(React.createElement(LocationActions, {location}));
        await clickAndFlush('Quick Tag (print 1 label)');
        assert.deepEqual(printCalls, [[location, locationLabelTemplate, {copies: 1}]]);
        assert.deepEqual(printOutcomes(toastCalls), [{type: 'success', description: 'Printed label for Shelf B'}]);
    });

    it('does not print when the printer is disconnected', async () => {
        isConnected = false;
        render(React.createElement(LocationActions, {location}));
        await clickAndFlush('Quick Tag (print 1 label)');
        assert.equal(printCalls.length, 0);
        assert.match(toastCalls[0].description, /Printer is not connected/);
    });

    it('opens the label preview for the location', async () => {
        render(React.createElement(LocationActions, {location}));
        await clickAndFlush('Preview & Print...');
        assert.ok(screen.getByText('Label preview'));
        assert.equal(previewDialogProps.item, location);
        assert.equal(previewDialogProps.template, locationLabelTemplate);
    });

    it('opens the parent dialog and forwards parent changes', async () => {
        const changes = [];
        render(React.createElement(LocationActions, {location, onParentChanged: (parent) => changes.push(parent)}));
        assert.equal(screen.queryByText('Set parent'), null);
        await clickAndFlush('Parent Location');
        assert.ok(screen.getByText('Set parent'));
        assert.equal(parentDialogProps.locationId, '20');
        assert.equal(parentDialogProps.locationName, 'Shelf B');
        assert.equal(parentDialogProps.canRemoveParent, true);
        parentDialogProps.onParentChanged(null);
        assert.deepEqual(changes, [null]);
    });

    it('opens the audit for the location', async () => {
        render(React.createElement(LocationActions, {location}));
        await clickAndFlush('Audit Location');
        assert.deepEqual(routerPushes, ['/location/20/audit']);
    });

    it('only allows removing the parent of a location that has one', () => {
        render(React.createElement(LocationActions, {location: {...location, location: null}}));
        assert.equal(parentDialogProps.canRemoveParent, false);
    });
});
