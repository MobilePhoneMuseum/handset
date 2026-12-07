import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const source = await readFile(new URL('./change-product-location-dialog.tsx', import.meta.url), 'utf8');
const compile = (code) => typescript.transpileModule(code, {
    compilerOptions: {
        esModuleInterop: true,
        jsx: typescript.JsxEmit.ReactJSX,
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2020,
    },
}).outputText;
const compiled = compile(source);
// The wrapper only supplies the mutations; the shared dialog does the work, so it is loaded for real.
const sharedCompiled = compile(await readFile(new URL('../change-item-location-dialog.tsx', import.meta.url), 'utf8'));
let sharedModule;
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.MutationObserver = dom.window.MutationObserver;
Object.defineProperty(globalThis, 'navigator', {value: dom.window.navigator, configurable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const {act, cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const productClient = {name: 'Apollo client'};
const location = {id: 'loc-1', name: 'New Location'};
const currentLocation = {id: 'current-loc', name: 'Current Location'};
const locationSlug = 'i.mpm.ax/loc/';
let lookupCalls;
let mutationCalls;
let mutationDocuments;
let invalidationCalls;
let toastCalls;
let locationChangedCalls;
let lookupHandler;
let mutationHandler;
let invalidationHandler;
const singleMutation = {};
const batchMutation = {};

const componentModule = {exports: {}};
const requireMock = (specifier) => {
    if (specifier === 'react') return React;
    if (specifier === '@/components/change-item-location-dialog') {
        if (!sharedModule) {
            sharedModule = {exports: {}};
            new Function('require', 'module', 'exports', sharedCompiled)(requireMock, sharedModule, sharedModule.exports);
        }
        return sharedModule.exports;
    }
    if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
    if (specifier === '@apollo/client/react') {
        return {
            useApolloClient: () => productClient,
            useMutation: (document) => [async (options) => {
                mutationDocuments.push(document);
                mutationCalls.push(options);
                return mutationHandler(options);
            }],
        };
    }
    if (specifier === '@/components/ui/button') {
        return {
            Button: ({children, variant, ...props}) => React.createElement('button', {
                ...props,
                'data-variant': variant,
            }, children),
        };
    }
    if (specifier === '@/components/ui/dialog') {
        return {
            Dialog: ({open, children}) => open ? React.createElement(React.Fragment, null, children) : null,
            DialogContent: ({children}) => React.createElement('section', {role: 'dialog'}, children),
            DialogDescription: ({children}) => React.createElement('p', null, children),
            DialogFooter: ({children}) => React.createElement('div', null, children),
            DialogHeader: ({children}) => React.createElement('header', null, children),
            DialogTitle: ({children}) => React.createElement('h2', null, children),
        };
    }
    if (specifier === '@/components/ui/field') {
        return {
            Field: ({children, ...props}) => React.createElement('div', {role: 'group', ...props}, children),
            FieldDescription: ({children, ...props}) => React.createElement('p', props, children),
            FieldError: ({children, ...props}) => React.createElement('div', props, children),
            FieldGroup: ({children, ...props}) => React.createElement('div', props, children),
            FieldLabel: ({children, ...props}) => React.createElement('label', props, children),
        };
    }
    if (specifier === '@/components/ui/input') {
        return {Input: (props) => React.createElement('input', props)};
    }
    if (specifier === '@/components/ui/tooltip') {
        return {
            Tooltip: ({children}) => React.createElement(React.Fragment, null, children),
            TooltipContent: ({children}) => React.createElement('div', null, children),
            TooltipTrigger: ({children}) => React.createElement(React.Fragment, null, children),
        };
    }
    if (specifier === '@/components/ui/toast') {
        return {toast: {add: (toast) => toastCalls.push(toast)}};
    }
    if (specifier === '@/app/products/change-product-location') {
        return {CHANGE_PRODUCT_LOCATION: singleMutation, CHANGE_PRODUCT_LOCATIONS: batchMutation};
    }
    if (specifier === '@/app/locations/location-queries') {
        return {
            lookupLocationById: (...args) => {
                lookupCalls.push(args);
                return lookupHandler(...args);
            },
        };
    }
    if (specifier === '@/lib/apollo/product-cache') {
        return {
            invalidateProductCache: (...args) => {
                invalidationCalls.push(args);
                return invalidationHandler(...args);
            },
        };
    }
    if (specifier === '@/lib/env') return {appShortUrl: 'https://i.mpm.ax'};
    if (specifier === '@/lib/location-slug') return {location_slug: locationSlug};
    if (specifier === '@/lib/product-location-errors') {
        return require('../../lib/product-location-errors.ts');
    }
    if (specifier === '@/lib/validations/location-link') {
        return require('../../lib/validations/location-link.ts');
    }
    if (specifier === '@hugeicons/react') {
        return {
            HugeiconsIcon: ({icon, ...props}) => React.createElement('span', {
                ...props,
                'data-testid': icon?.name === 'ArrowDown02Icon' ? 'transition-icon' : undefined,
            }),
        };
    }
    if (specifier === '@hugeicons/core-free-icons') {
        return {ArrowDown02Icon: {name: 'ArrowDown02Icon'}, Loading03Icon: {name: 'Loading03Icon'}};
    }
    throw new Error(`Unexpected dependency: ${specifier}`);
};
new Function('require', 'module', 'exports', compiled)(requireMock, componentModule, componentModule.exports);

const {ChangeProductLocationDialog} = componentModule.exports;

function DialogHarness({
                           productId,
                           productIds,
                           currentLocation: rowLocation = currentLocation,
                           onLocationChanged = (nextLocation) => locationChangedCalls.push(nextLocation),
                       } = {}) {
    const [open, setOpen] = React.useState(true);
    return React.createElement(
        React.Fragment,
        null,
        React.createElement('button', {type: 'button', onClick: () => setOpen(true)}, 'Open change location'),
        React.createElement(ChangeProductLocationDialog, {
            ...(productIds ? {productIds} : {productId: productId ?? 'product-1', currentLocation: rowLocation}),
            open,
            onOpenChange: setOpen,
            onLocationChanged,
        }),
    );
}

function fillLocationLink(value = `${locationSlug}loc-1`) {
    fireEvent.change(screen.getByLabelText('New Location'), {target: {value}});
}

function submitForm() {
    fireEvent.click(screen.getByRole('button', {name: 'Change location'}));
}

async function submitAndFlush() {
    await act(async () => {
        submitForm();
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

describe('ChangeProductLocationDialog', {concurrency: false}, () => {
    beforeEach(() => {
        lookupCalls = [];
        mutationCalls = [];
        mutationDocuments = [];
        invalidationCalls = [];
        toastCalls = [];
        locationChangedCalls = [];
        lookupHandler = async () => location;
        mutationHandler = async () => ({data: {update_product_item: {id: 'product-1', location}}});
        invalidationHandler = async () => true;
    });

    afterEach(() => cleanup());

    it('sets one verified location on all selected products without displaying a current location', async () => {
        mutationHandler = async () => ({data: {update_product_items: [{id: 'product-1'}, {id: 'product-2'}]}});
        render(React.createElement(DialogHarness, {productIds: ['product-1', 'product-2']}));
        assert.ok(screen.getByRole('heading', {name: 'Set Product Locations'}));
        assert.equal(screen.queryByLabelText('Current Location'), null);
        fillLocationLink();
        await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Set location'})));

        assert.deepEqual(lookupCalls, [[productClient, 'loc-1']]);
        assert.deepEqual(mutationDocuments, [batchMutation]);
        assert.deepEqual(mutationCalls, [{
            variables: {
                ids: ['product-1', 'product-2'],
                data: {location: {id: 'loc-1'}}
            }
        }]);
        assert.deepEqual(invalidationCalls, [[productClient, ['product-1', 'product-2']]]);
        assert.deepEqual(locationChangedCalls, [{id: 'loc-1', name: 'New Location', slug: undefined, type: undefined}]);
        assert.equal(screen.queryByRole('dialog'), null);
    });

    it('reports partial bulk updates without clearing the selection and refreshes the product cache', async () => {
        mutationHandler = async () => ({data: {update_product_items: [{id: 'product-1'}]}});
        render(React.createElement(DialogHarness, {productIds: ['product-1', 'product-2']}));
        fillLocationLink();
        await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Set location'})));

        assert.match(screen.getByRole('alert').textContent, /1 of 2 products/);
        assert.deepEqual(invalidationCalls, [[productClient, ['product-1', 'product-2']]]);
        assert.deepEqual(locationChangedCalls, []);
        assert.ok(screen.getByRole('dialog'));
    });

    it('does not perform a bulk mutation when location verification fails', async () => {
        lookupHandler = async () => null;
        render(React.createElement(DialogHarness, {productIds: ['product-1', 'product-2']}));
        fillLocationLink();
        await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Set location'})));

        assert.match(screen.getByRole('alert').textContent, /No accessible location/);
        assert.deepEqual(mutationCalls, []);
        assert.deepEqual(locationChangedCalls, []);
    });

    it('keeps the batch dialog open when the update fails', async () => {
        mutationHandler = async () => {
            throw new Error('Network unavailable');
        };
        render(React.createElement(DialogHarness, {productIds: ['product-1', 'product-2']}));
        fillLocationLink();
        await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Set location'})));

        assert.match(screen.getByRole('alert').textContent, /Unable to update/);
        assert.deepEqual(locationChangedCalls, []);
        assert.ok(screen.getByRole('dialog'));
    });

    it('warns when the bulk update succeeds but the product list cannot refresh', async () => {
        mutationHandler = async () => ({data: {update_product_items: [{id: 'product-1'}, {id: 'product-2'}]}});
        invalidationHandler = async () => false;
        render(React.createElement(DialogHarness, {productIds: ['product-1', 'product-2']}));
        fillLocationLink();
        await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Set location'})));

        assert.equal(toastCalls.at(-1).type, 'warning');
        assert.match(toastCalls.at(-1).description, /could not be refreshed/);
        assert.equal(locationChangedCalls.length, 1);
        assert.equal(screen.queryByRole('dialog'), null);
    });

    it('prevents duplicate bulk submissions while the location lookup is pending', async () => {
        let resolveLookup;
        lookupHandler = () => new Promise((resolve) => {
            resolveLookup = resolve;
        });
        mutationHandler = async () => ({data: {update_product_items: [{id: 'product-1'}, {id: 'product-2'}]}});
        render(React.createElement(DialogHarness, {productIds: ['product-1', 'product-2']}));
        fillLocationLink();
        const form = screen.getByRole('button', {name: 'Set location'}).closest('form');

        fireEvent.submit(form);
        fireEvent.submit(form);
        assert.equal(lookupCalls.length, 1);
        assert.equal(screen.getByRole('button', {name: 'Saving...'}).disabled, true);
        await act(async () => resolveLookup(location));
        assert.equal(mutationCalls.length, 1);
    });
    it('shows an accessible labeled field and resets the input after cancellation', () => {
        render(React.createElement(DialogHarness));
        assert.ok(screen.getByRole('heading', {name: 'Change Product Location'}));
        fillLocationLink();
        fireEvent.click(screen.getByRole('button', {name: 'Cancel'}));

        assert.equal(screen.queryByRole('dialog'), null);
        assert.deepEqual(locationChangedCalls, []);
        fireEvent.click(screen.getByRole('button', {name: 'Open change location'}));
        assert.equal(screen.getByLabelText('New Location').value, '');
    });

    it('shows the current location above the destination with a downward transition arrow', () => {
        render(React.createElement(DialogHarness));

        const source = screen.getByLabelText('Current Location');
        assert.equal(source.value, 'Current Location');
        assert.equal(source.readOnly, true);
        const arrow = screen.getByTestId('transition-icon');
        const destination = screen.getByLabelText('New Location');
        assert.ok(source.compareDocumentPosition(arrow) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
        assert.ok(arrow.compareDocumentPosition(destination) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('shows a fallback when the product has no current location', () => {
        render(React.createElement(DialogHarness, {currentLocation: null}));

        assert.equal(screen.getByLabelText('Current Location').value, 'No current location');
    });

    it('shows the location ID when the current location has no name', () => {
        render(React.createElement(DialogHarness, {currentLocation: {id: 'current-loc', name: null}}));

        assert.equal(screen.getByLabelText('Current Location').value, 'Unnamed location (current-loc)');
    });

    it('uses accessible guidance for IDs and configured location links', () => {
        render(React.createElement(DialogHarness));

        const input = screen.getByLabelText('New Location');
        assert.equal(input.getAttribute('placeholder'), '/loc/ URI or Location ID');
        const description = screen.getByText((text) => text.includes(locationSlug));
        assert.match(description.textContent, /Accepts either/);
        assert.match(description.textContent, /numeric Location ID/);
        assert.ok(input.getAttribute('aria-describedby').includes(description.id));
    });

    it('shows parser validation errors without looking up or mutating a location', async () => {
        render(React.createElement(DialogHarness));
        fillLocationLink('example.com/loc/loc-1');
        submitForm();

        assert.match(screen.getByRole('alert').textContent, /i\.mpm\.ax\/loc\/\[ID\]/i);
        assert.equal(lookupCalls.length, 0);
        assert.equal(mutationCalls.length, 0);
        assert.equal(invalidationCalls.length, 0);
    });

    it('clears and refocuses the input for a configured-host URI without the location path', async () => {
        render(React.createElement(DialogHarness));
        fillLocationLink('https://i.mpm.ax/123');
        await submitAndFlush();

        const input = screen.getByLabelText('New Location');
        assert.equal(
            screen.getByRole('alert').textContent,
            "That isn't a Location URI. Please scan a Location URI, or enter the ID manually.",
        );
        assert.equal(input.value, '');
        assert.equal(document.activeElement, input);
        assert.equal(lookupCalls.length, 0);
        assert.equal(mutationCalls.length, 0);
        assert.equal(invalidationCalls.length, 0);
    });

    it('keeps the input available when the location does not exist', async () => {
        lookupHandler = async () => null;
        render(React.createElement(DialogHarness));
        fillLocationLink();
        await submitAndFlush();

        assert.match(screen.getByRole('alert').textContent, /No accessible location/);
        assert.equal(screen.getByLabelText('New Location').value, 'i.mpm.ax/loc/loc-1');
        assert.equal(mutationCalls.length, 0);
        assert.equal(invalidationCalls.length, 0);
    });

    it('reports location lookup permission failures and keeps the dialog open', async () => {
        lookupHandler = async () => {
            throw new Error('Forbidden');
        };
        render(React.createElement(DialogHarness));
        fillLocationLink();
        await submitAndFlush();

        assert.match(screen.getByRole('alert').textContent, /permission to access that location/i);
        assert.equal(screen.getByLabelText('New Location').value, 'i.mpm.ax/loc/loc-1');
        assert.equal(mutationCalls.length, 0);
        assert.equal(invalidationCalls.length, 0);
    });

    it('submits the selected location and closes with success feedback', async () => {
        render(React.createElement(DialogHarness));
        fillLocationLink();
        await submitAndFlush();

        assert.equal(screen.queryByRole('dialog'), null);
        assert.equal(lookupCalls[0][0], productClient);
        assert.equal(lookupCalls[0][1], 'loc-1');
        assert.deepEqual(mutationDocuments, [singleMutation]);
        assert.deepEqual(mutationCalls[0].variables, {
            id: 'product-1',
            data: {location: {id: 'loc-1'}},
        });
        assert.deepEqual(invalidationCalls, [[productClient, 'product-1']]);
        assert.deepEqual(locationChangedCalls, [{id: 'loc-1', name: 'New Location', slug: undefined, type: undefined}]);
        assert.equal(toastCalls[0].type, 'success');
        assert.match(toastCalls[0].description, /New Location/);
    });

    it('looks up and submits an ID without a location link prefix', async () => {
        render(React.createElement(DialogHarness));
        fillLocationLink('loc-1');
        await submitAndFlush();

        assert.equal(lookupCalls[0][1], 'loc-1');
        assert.deepEqual(mutationCalls[0].variables, {
            id: 'product-1',
            data: {location: {id: 'loc-1'}},
        });
        assert.equal(screen.queryByRole('dialog'), null);
    });

    it('keeps the modal and input when the mutation returns no product', async () => {
        mutationHandler = async () => ({data: {update_product_item: null}});
        render(React.createElement(DialogHarness));
        fillLocationLink();
        await submitAndFlush();

        assert.match(screen.getByRole('alert').textContent, /product was not updated/i);
        assert.equal(screen.getByLabelText('New Location').value, 'i.mpm.ax/loc/loc-1');
        assert.equal(invalidationCalls.length, 0);
        assert.equal(toastCalls.length, 0);
        assert.deepEqual(locationChangedCalls, []);
    });

    it('reports mutation network failures without invalidating the product cache', async () => {
        mutationHandler = async () => {
            throw new Error('Network unavailable');
        };
        render(React.createElement(DialogHarness));
        fillLocationLink();
        await submitAndFlush();

        assert.match(screen.getByRole('alert').textContent, /Unable to update this product location/i);
        assert.equal(screen.getByLabelText('New Location').value, 'i.mpm.ax/loc/loc-1');
        assert.equal(invalidationCalls.length, 0);
        assert.equal(toastCalls.length, 0);
    });

    it('shows the new location on the cached product while the save is in flight', async () => {
        render(React.createElement(DialogHarness));
        fillLocationLink();
        await submitAndFlush();

        assert.deepEqual(mutationCalls[0].optimisticResponse, {
            update_product_item: {
                __typename: 'product',
                id: mutationCalls[0].variables.id,
                location: {
                    __typename: 'archive_location',
                    id: 'loc-1',
                    name: 'New Location',
                    slug: undefined,
                    type: undefined
                },
            },
        });
    });

    it('distinguishes a saved update from a failed list refresh', async () => {
        invalidationHandler = async () => false;
        render(React.createElement(DialogHarness));
        fillLocationLink();
        await submitAndFlush();

        // The save is confirmed, so the dialog closes and says so; the failed refresh follows as a warning.
        assert.equal(screen.queryByRole('dialog'), null);
        assert.deepEqual(toastCalls.map((toast) => toast.type), ['success', 'warning']);
        assert.match(toastCalls[1].description, /Products list could not be refreshed/i);
    });

    it('prevents duplicate submissions while a lookup is pending', async () => {
        let resolveLookup;
        lookupHandler = () => new Promise((resolve) => {
            resolveLookup = resolve;
        });
        render(React.createElement(DialogHarness));
        fillLocationLink();
        const submitButton = screen.getByRole('button', {name: 'Change location'});
        const form = submitButton.closest('form');

        fireEvent.submit(form);
        fireEvent.submit(form);
        assert.equal(lookupCalls.length, 1);
        assert.equal(screen.getByRole('button', {name: 'Saving...'}).disabled, true);

        await act(async () => {
            resolveLookup(location);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        assert.equal(screen.queryByRole('dialog'), null);
        assert.equal(mutationCalls.length, 1);
    });
});