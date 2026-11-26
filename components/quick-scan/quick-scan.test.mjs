import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {afterEach, beforeEach, describe, it} from 'node:test';
import typescript from 'typescript';

const require = createRequire(import.meta.url);
const React = require('react');
const source = await readFile(new URL('./quick-scan.tsx', import.meta.url), 'utf8');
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

const {act, cleanup, fireEvent, render, screen} = await import('@testing-library/react');
const apolloClient = {name: 'Apollo client'};
const productOne = {
    id: '1',
    status: 'published',
    imei: '356938035643809',
    description: null,
    location: {id: '10', name: 'Shelf A', slug: null, type: null},
    model_id: {id: 'm1', name: 'Nokia 3310', display_name: null, brand_id: {id: 'b1', name: 'Nokia'}},
};
const productTwo = {...productOne, id: '2', imei: '490154203237518', location: null};
const location = {id: '20', name: 'Shelf B'};
let productLookupCalls;
let locationLookupCalls;
let mutationCalls;
let invalidationCalls;
let toastCalls;
let productLookupHandler;
let locationLookupHandler;
let mutationHandler;

const componentModule = {exports: {}};
new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
        if (specifier === 'react') return React;
        if (specifier === 'react/jsx-runtime') return require('react/jsx-runtime');
        if (specifier === '@apollo/client/react') {
            return {
                useApolloClient: () => apolloClient,
                useMutation: () => [async (options) => {
                    mutationCalls.push(options);
                    return mutationHandler(options);
                }],
            };
        }
        if (specifier === '@/components/page-headbar') {
            return {
                __esModule: true,
                default: ({
                              title,
                              children
                          }) => React.createElement('div', null, React.createElement('h1', null, title), children)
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
        if (specifier === '@/components/ui/card') {
            return {
                Card: ({children}) => React.createElement('section', null, children),
                CardContent: ({children}) => React.createElement('div', null, children),
                CardHeader: ({children}) => React.createElement('header', null, children),
                CardTitle: ({children}) => React.createElement('h3', null, children),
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
                FieldError: ({children, ...props}) => React.createElement('div', props, children),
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
        if (specifier === '@/components/products/product-summary-card') {
            return {
                getProductTitle: (product) => `Product ${product.id}`,
                ProductSummaryCard: ({product}) => React.createElement('article', {'data-testid': 'product-card'},
                    `Product ${product.id} @ ${product.location?.name ?? 'No location'}`),
            };
        }
        if (specifier === '@/components/products/product-actions') {
            return {
                ProductActions: ({product, onLocationChanged}) => React.createElement('button', {
                    type: 'button',
                    onClick: () => onLocationChanged({id: '30', name: 'Shelf C'}),
                }, `Actions for ${product.id}`),
            };
        }
        if (specifier === '@/app/quick-scan/queries') {
            return {
                lookupScannedProduct: (...args) => {
                    productLookupCalls.push(args);
                    return productLookupHandler(...args);
                },
            };
        }
        if (specifier === '@/app/locations/location-queries') {
            return {
                lookupLocationById: (...args) => {
                    locationLookupCalls.push(args);
                    return locationLookupHandler(...args);
                },
            };
        }
        if (specifier === '@/app/products/change-product-location') return {CHANGE_PRODUCT_LOCATION: {}};
        if (specifier === '@/lib/apollo/product-cache') {
            return {
                invalidateProductCache: async (...args) => {
                    invalidationCalls.push(args);
                    return true;
                },
            };
        }
        if (specifier === '@/lib/location-slug') return {shortUrlHost: 'i.mpm.ax'};
        if (specifier === '@/lib/product-location-errors') return require('../../lib/product-location-errors.ts');
        if (specifier === '@/lib/scan-code') return require('../../lib/scan-code.ts');
        if (specifier === '@hugeicons/react') return {HugeiconsIcon: () => null};
        if (specifier === '@hugeicons/core-free-icons') return {};
        throw new Error(`Unexpected dependency: ${specifier}`);
    },
    componentModule,
    componentModule.exports,
);

const {QuickScan} = componentModule.exports;

async function scan(value) {
    fireEvent.change(screen.getByRole('textbox'), {target: {value}});
    await act(async () => {
        fireEvent.submit(screen.getByRole('textbox').closest('form'));
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

describe('QuickScan', {concurrency: false}, () => {
    beforeEach(() => {
        productLookupCalls = [];
        locationLookupCalls = [];
        mutationCalls = [];
        invalidationCalls = [];
        toastCalls = [];
        productLookupHandler = async (_client, lookup) => ('id' in lookup && lookup.id === '2') || lookup.imei === productTwo.imei
            ? productTwo
            : productOne;
        locationLookupHandler = async () => location;
        mutationHandler = async () => ({
            data: {
                update_product_item: {
                    id: '1',
                    location: {...location, slug: null, type: null}
                }
            }
        });
    });

    afterEach(() => cleanup());

    it('looks up a product by IMEI and by product link', async () => {
        render(React.createElement(QuickScan));
        await scan(productOne.imei);
        assert.deepEqual(productLookupCalls, [[apolloClient, {imei: productOne.imei}]]);
        assert.equal(screen.getByTestId('product-card').textContent, 'Product 1 @ Shelf A');

        await scan('https://i.mpm.ax/pr/2');
        assert.deepEqual(productLookupCalls[1], [apolloClient, {id: '2'}]);
        assert.equal(screen.getByTestId('product-card').textContent, 'Product 2 @ No location');
        assert.equal(screen.getByRole('textbox').value, '');
    });

    it('shows an error when no product is found', async () => {
        productLookupHandler = async () => null;
        render(React.createElement(QuickScan));
        await scan('i.mpm.ax/pr/99');
        assert.equal(screen.getByRole('alert').textContent, 'No product was found for ID 99.');
        assert.equal(screen.queryByTestId('product-card'), null);
    });

    it('shows not-implemented modals for location and asset codes before a product is scanned', async () => {
        render(React.createElement(QuickScan));
        await scan('i.mpm.ax/loc/20');
        assert.ok(screen.getByRole('heading', {name: 'Locations are not yet implemented'}));
        fireEvent.click(screen.getByRole('button', {name: 'OK'}));
        assert.equal(screen.queryByRole('dialog'), null);

        await scan('i.mpm.ax/a/5');
        assert.ok(screen.getByRole('heading', {name: 'Assets are not yet implemented'}));
        assert.equal(locationLookupCalls.length, 0);
        assert.equal(productLookupCalls.length, 0);
    });

    it('moves the shown product to a scanned location', async () => {
        render(React.createElement(QuickScan));
        await scan(productOne.imei);
        await scan('i.mpm.ax/loc/20');

        assert.deepEqual(locationLookupCalls, [[apolloClient, '20']]);
        assert.deepEqual(mutationCalls, [{variables: {id: '1', data: {location: {id: '20'}}}}]);
        assert.deepEqual(invalidationCalls, [[apolloClient, '1']]);
        assert.deepEqual(toastCalls, [{type: 'success', description: 'Product 1 moved to Shelf B.'}]);
        assert.equal(screen.getByTestId('product-card').textContent, 'Product 1 @ Shelf B');
    });

    it('does not update the product when the scanned location is missing', async () => {
        locationLookupHandler = async () => null;
        render(React.createElement(QuickScan));
        await scan(productOne.imei);
        await scan('i.mpm.ax/loc/404');

        assert.equal(mutationCalls.length, 0);
        assert.match(screen.getByRole('alert').textContent, /No accessible location/);
        assert.equal(screen.getByTestId('product-card').textContent, 'Product 1 @ Shelf A');
    });

    it('shows the asset modal after a product is scanned', async () => {
        render(React.createElement(QuickScan));
        await scan(productOne.imei);
        await scan('i.mpm.ax/a/5');
        assert.ok(screen.getByRole('heading', {name: 'Assets are not yet implemented'}));
        assert.equal(mutationCalls.length, 0);
    });

    it('rejects unrecognised short links and clears the input', async () => {
        render(React.createElement(QuickScan));
        await scan('i.mpm.ax/foo/1');
        assert.match(screen.getByRole('alert').textContent, /Unrecognised i\.mpm\.ax code/);
        assert.equal(screen.getByRole('textbox').value, '');
        assert.equal(productLookupCalls.length, 0);
    });

    it('shows product actions and applies location changes made through them', async () => {
        render(React.createElement(QuickScan));
        assert.equal(screen.queryByRole('button', {name: /Actions for/}), null);
        assert.equal(screen.queryByRole('heading', {name: 'Actions'}), null);
        await scan(productOne.imei);
        const actionsHeading = screen.getByRole('heading', {name: 'Actions'});
        assert.ok(actionsHeading.closest('section').contains(screen.getByRole('button', {name: 'Actions for 1'})));
        fireEvent.click(screen.getByRole('button', {name: 'Actions for 1'}));
        assert.equal(screen.getByTestId('product-card').textContent, 'Product 1 @ Shelf C');
    });

    it('lists the scan actions available for the current state', async () => {
        render(React.createElement(QuickScan));
        const items = () => screen.getByRole('list', {name: 'Scan Actions'}).querySelectorAll('li');
        assert.deepEqual([...items()].map((item) => item.textContent), [
            'i.mpm.ax/pr/[ID] or IMEI → : Look up product',
            'i.mpm.ax/loc/[ID] → : Open location (not yet implemented)',
            'i.mpm.ax/a/[ID] → : Open asset (not yet implemented)',
        ]);

        await scan(productOne.imei);
        assert.deepEqual([...items()].map((item) => item.textContent), [
            'i.mpm.ax/pr/[ID] or IMEI → : Look up another product',
            'i.mpm.ax/loc/[ID] → : Move this product here',
            'i.mpm.ax/a/[ID] → : Open asset (not yet implemented)',
        ]);
        assert.equal(items()[1].className, '');
        assert.equal(items()[2].className, 'opacity-60');
    });

    it('clears the current product', async () => {
        render(React.createElement(QuickScan));
        await scan(productOne.imei);
        fireEvent.click(screen.getByRole('button', {name: 'Clear'}));
        assert.equal(screen.queryByTestId('product-card'), null);
        assert.equal(screen.getByText('Scan a label or IMEI').tagName, 'LABEL');
    });
});
